import { create } from 'zustand'
import { supabase } from '../lib/supabaseClient'

// ── Auth Store ───────────────────────────────────────────────────────────
export const useAuthStore = create((set, get) => ({
  session: null,
  user: null,
  profile: null,
  isLoading: true,
  authModalOpen: false,
  authModalMode: 'login',

  init: async () => {
    const { data: { session } } = await supabase.auth.getSession()
    
    // Check if session is older than 24 hours
    if (session?.user?.last_sign_in_at) {
      const lastSignIn = new Date(session.user.last_sign_in_at).getTime()
      if (Date.now() - lastSignIn > 24 * 60 * 60 * 1000) {
        await supabase.auth.signOut()
        set({ session: null, user: null, profile: null, isLoading: false })
        return
      }
    }

    // Fetch profile before ending loading state to prevent route redirects
    if (session?.user) {
      await get().fetchProfile(session.user.id)
    }

    set({ session, user: session?.user ?? null, isLoading: false })
    
    supabase.auth.onAuthStateChange(async (event, session) => {
      if (session?.user?.last_sign_in_at) {
        const lastSignIn = new Date(session.user.last_sign_in_at).getTime()
        if (Date.now() - lastSignIn > 24 * 60 * 60 * 1000) {
          supabase.auth.signOut()
          set({ session: null, user: null, profile: null })
          return
        }
      }
      
      if (session?.user) {
        await get().fetchProfile(session.user.id)
        if (event === 'SIGNED_IN') {
          try {
            fetch(`${import.meta.env.VITE_API_URL}/api/admin/audit-logs/activity`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action_type: 'LOGIN',
                user_id: session.user.id,
                user_name: session.user.user_metadata?.full_name || session.user.email,
                user_role: 'devotee',
                page_url: '/login'
              })
            }).catch(() => {})
          } catch (e) {}
        }
      } else {
        set({ profile: null })
      }
      
      set({ session, user: session?.user ?? null })
    })
  },

  fetchProfile: async (userId) => {
    const { data } = await supabase
      .from('users')
      .select('*')
      .eq('id', userId)
      .single()
    if (data) set({ profile: data })
  },

  openAuthModal: (mode = 'login') => set({ authModalOpen: true, authModalMode: mode }),
  closeAuthModal: () => set({ authModalOpen: false }),

  signOut: async () => {
    const currentUser = get().user
    if (currentUser) {
      try {
        fetch(`${import.meta.env.VITE_API_URL}/api/admin/audit-logs/activity`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action_type: 'LOGOUT',
            user_id: currentUser.id,
            user_name: currentUser.user_metadata?.full_name || currentUser.email,
            user_role: 'devotee',
            page_url: '/logout'
          })
        }).catch(() => {})
      } catch (e) {}
    }
    await supabase.auth.signOut()
    set({ session: null, user: null, profile: null })
  },
}))

// ── Notice Store ──────────────────────────────────────────────────────────
export const useNoticeStore = create((set) => ({
  notices: [],
  dismissed: [],

  fetchNotices: async () => {
    const { data } = await supabase
      .from('notices')
      .select('*')
      .eq('is_active', true)
      .order('priority', { ascending: true })
      .limit(5)
    if (data) set({ notices: data })
  },

  dismiss: (id) => set((s) => ({ dismissed: [...s.dismissed, id] })),
}))

function parseHoldIsoMs(raw) {
  if (!raw || typeof raw !== 'string') return Number.NaN
  const trimmed = raw.trim()
  const hasTimezone = /(?:[Zz]|[+-]\d{2}:?\d{2})$/.test(trimmed)
  const isLocalHost =
    typeof window !== 'undefined' &&
    ['localhost', '127.0.0.1'].includes(window.location.hostname)
  const normalized = !hasTimezone && !isLocalHost ? `${trimmed}Z` : trimmed
  return new Date(normalized).getTime()
}

function resolveHoldExpiryMs(hold) {
  const expMs = parseHoldIsoMs(hold?.expiresAt)
  const serverNowMs = parseHoldIsoMs(hold?.serverNow)
  if (Number.isFinite(expMs) && Number.isFinite(serverNowMs)) {
    return Date.now() + Math.max(0, expMs - serverNowMs)
  }
  if (Number.isFinite(expMs)) return expMs
  return Date.now() + 10 * 60 * 1000
}

// ── Booking Hold Store ───────────────────────────────────────────────────
export const useBookingStore = create((set, get) => ({
  hold: null,
  secondsLeft: 0,
  timerInterval: null,
  leaveHandler: null,
  onExpireHandler: null,

  setHold: (hold, onExpire) => {
    const old = get().timerInterval
    if (old) clearInterval(old)
    const nextExpireHandler = typeof onExpire === 'function' ? onExpire : get().onExpireHandler
    const expiresAt = resolveHoldExpiryMs(hold)
    const initialSecs = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000))
    if (initialSecs === 0) {
      set({ hold: null, secondsLeft: 0, timerInterval: null, onExpireHandler: null })
      if (hold?.holdId && typeof nextExpireHandler === 'function') {
        nextExpireHandler(hold)
      }
      return
    }
    set({ hold, secondsLeft: initialSecs, onExpireHandler: nextExpireHandler || null })
    const interval = setInterval(() => {
      const secs = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000))
      set({ secondsLeft: secs })
      if (secs === 0) {
        const expiredHold = get().hold || hold
        const handler = get().onExpireHandler
        clearInterval(get().timerInterval)
        set({ hold: null, timerInterval: null, onExpireHandler: null })
        if (expiredHold?.holdId && typeof handler === 'function') {
          handler(expiredHold)
        }
      }
    }, 1000)
    set({ timerInterval: interval })
  },

  clearHold: () => {
    const old = get().timerInterval
    if (old) clearInterval(old)
    set({ hold: null, secondsLeft: 0, timerInterval: null, onExpireHandler: null })
  },

  setLeaveHandler: (fn) => set({ leaveHandler: fn }),

  requestLeaveSession: (onConfirm) => {
    const handler = get().leaveHandler
    if (get().hold && handler) {
      handler(onConfirm)
      return true
    }
    return false
  },
}))
