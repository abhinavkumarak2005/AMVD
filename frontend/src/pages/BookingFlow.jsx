import React, { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, useNavigate, useBlocker, Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  CalendarDays, Users, CreditCard, Clock, ChevronRight, ChevronLeft,
  Loader2, AlertCircle, X, FileText, CheckCircle2, Info, Landmark, Lock, LogOut
} from 'lucide-react'
import Header from '../components/layout/Header'
import Footer from '../components/layout/Footer'
import templeIcon from '../assets/temple.png'
import { useAuthStore, useBookingStore } from '../store'
import api from '../lib/api'
import { toast } from 'sonner'
import { format, addDays } from 'date-fns'
import ExemptionModal from '../components/layout/ExemptionModal'
import {
  COUNTRY_PHONE_RULES,
  formatAdvanceDays,
  formatCategory,
  formatPhoneForStorage,
  getPhoneRule,
  parsePhoneWithCountry,
  validatePhoneForCountry,
} from '../lib/formatters'
import DatePicker from 'react-datepicker'
import 'react-datepicker/dist/react-datepicker.css'

const STEPS = [
  { id: 1, label: 'Select Date', icon: CalendarDays },
  { id: 2, label: 'Devotee Details', icon: Users },
  { id: 3, label: 'Review & Pay', icon: CreditCard },
]

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/

function createEmptyDevotee(index = 0) {
  return {
    fullName: '',
    email: '',
    age: '',
    relation: index === 0 ? 'Self' : '',
    countryIso: 'IN',
    countryCode: '+91',
    phone: '',
  }
}

function getDevoteeFieldError(person, index, field, isSponsorshipService) {
  const p = person || {}
  if (field === 'fullName') {
    const val = (p.fullName || '').trim()
    if (!val) return 'Full Name is required.'
    if (/\d/.test(val)) return 'Full Name cannot contain numbers.'
    if (!/[\p{L}]/u.test(val) || !/^[\p{L}\s.'-]+$/u.test(val)) {
      return 'Enter a valid name using letters, spaces, dots, or hyphens.'
    }
    return null
  }
  if (field === 'age') {
    const raw = String(p.age ?? '').trim()
    if (!raw) return 'Age is required.'
    const ageNum = Number(raw)
    if (!Number.isInteger(ageNum) || ageNum < 1 || ageNum > 110) {
      return 'Enter a valid age between 1 and 110.'
    }
    return null
  }
  if (field === 'phone') {
    return validatePhoneForCountry(p.countryIso || p.countryCode || '+91', p.phone || '')
  }
  if (field === 'email') {
    const val = (p.email || '').trim()
    if (!val) return 'Email address is required.'
    if (!EMAIL_REGEX.test(val)) return 'Enter an email address in the format you@example.com.'
    return null
  }
  if (field === 'relation' && !isSponsorshipService && index > 0) {
    if (!(p.relation || '').trim()) return 'Relation to primary devotee is required.'
  }
  return null
}

function CountdownTimer({ onRequestClose }) {
  const { secondsLeft, hold } = useBookingStore()
  if (!hold) return null
  const mins = Math.floor(secondsLeft / 60)
  const secs = secondsLeft.toString().padStart(2, '0')
  const remSecs = (secondsLeft % 60).toString().padStart(2, '0')
  const urgent = secondsLeft < 120
  void secs
  return (
    <div className="flex items-center gap-2">
      <div className={`slot-timer tabular-nums ${urgent ? 'urgent' : ''}`}>
        <Clock size={12} aria-hidden="true" />
        <span>Slot held for {mins}:{remSecs}</span>
      </div>
      <button
        type="button"
        onClick={onRequestClose}
        className="pressable inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[var(--surface-subtle)] surface-hairline text-[11px] font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
        title="Release slot hold and exit session"
      >
        <LogOut size={11} aria-hidden="true" />
        <span>Close Session</span>
      </button>
    </div>
  )
}

export default function BookingFlow() {
  const { serviceId } = useParams()
  const navigate = useNavigate()
  const { session, user, profile } = useAuthStore()
  const { hold, secondsLeft, setHold, clearHold, setLeaveHandler } = useBookingStore()
  const [step, setStep] = useState(1)
  const [loading, setLoading] = useState(false)
  const [releasingSession, setReleasingSession] = useState(false)
  const [screenError, setScreenError] = useState(null)

  const [serviceDetails, setServiceDetails] = useState(null)

  // Booking Form State
  const [formData, setFormData] = useState({
    date: '',
    session: '',
    numPersons: 1,
    persons: [createEmptyDevotee(0)],
  })
  const [sameAsAccountHolder, setSameAsAccountHolder] = useState(false)
  const [touchedFields, setTouchedFields] = useState({})
  const [step2SubmitAttempted, setStep2SubmitAttempted] = useState(false)
  const manualPrimaryDraftRef = useRef(null)

  // Availability & Monthly Calendar Status State
  const [availability, setAvailability] = useState(null)
  const [fetchingAvailability, setFetchingAvailability] = useState(false)
  const [currentCalendarMonth, setCurrentCalendarMonth] = useState(new Date())
  const [monthAvailability, setMonthAvailability] = useState({})

  const [isBooked, setIsBooked] = useState(false)
  const [showTerms, setShowTerms] = useState(false)
  const [onlineArchanaiAck, setOnlineArchanaiAck] = useState(false)

  // Tax Exemption State
  const [exemptionLimit, setExemptionLimit] = useState(10000)
  const [showModal, setShowModal] = useState(false)
  const [txDetails, setTxDetails] = useState(null)

  // Leave / Close Session Confirmation Dialog State
  const leaveDialogRef = useRef(null)
  const stayButtonRef = useRef(null)
  const pendingCustomLeaveRef = useRef(null)
  const [customLeaveOpen, setCustomLeaveOpen] = useState(false)

  const holdRef = useRef(hold)
  const isBookedRef = useRef(isBooked)
  const currentMonthRef = useRef(currentCalendarMonth)
  const selectedDateRef = useRef(formData.date)
  const selectedSessionRef = useRef(formData.session)

  useEffect(() => {
    holdRef.current = hold
    isBookedRef.current = isBooked
  }, [hold, isBooked])

  useEffect(() => {
    currentMonthRef.current = currentCalendarMonth
    selectedDateRef.current = formData.date
    selectedSessionRef.current = formData.session
  }, [currentCalendarMonth, formData.date, formData.session])

  const releaseHoldBeacon = useCallback(() => {
    const h = holdRef.current
    if (h?.holdId && !isBookedRef.current) {
      holdRef.current = null
      const url = `${import.meta.env.VITE_API_URL}/api/bookings/release_hold`
      const payload = JSON.stringify({ hold_id: h.holdId })
      try {
        fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          keepalive: true,
        }).catch(() => {
          const blob = new Blob([payload], { type: 'application/json' })
          navigator.sendBeacon(url, blob)
        })
      } catch {
        const blob = new Blob([payload], { type: 'application/json' })
        navigator.sendBeacon(url, blob)
      }
    }
  }, [])

  const releaseHoldAsync = useCallback(async () => {
    const h = holdRef.current
    if (!h?.holdId || isBookedRef.current) {
      clearHold()
      return
    }
    holdRef.current = null
    try {
      await api.post('/api/bookings/release_hold', { hold_id: h.holdId })
    } catch (e) {
      console.error('Failed to release booking hold', e)
    } finally {
      clearHold()
    }
  }, [clearHold])

  // Block any in-app route navigation (Header links, Footer links, Browser Back/Forward, Back to Services)
  // whenever the countdown slot hold timer is actively running.
  const blocker = useBlocker(
    useCallback(
      ({ currentLocation, nextLocation }) => {
        if (!holdRef.current?.holdId || isBookedRef.current) return false
        return (
          currentLocation.pathname !== nextLocation.pathname ||
          currentLocation.search !== nextLocation.search ||
          currentLocation.hash !== nextLocation.hash
        )
      },
      []
    )
  )

  const isLeavePromptOpen = blocker.state === 'blocked' || customLeaveOpen

  // Register store leave handler so Header "Sign Out" or "Close Session" opens the same modal
  useEffect(() => {
    setLeaveHandler((onConfirm) => {
      pendingCustomLeaveRef.current = onConfirm
      setCustomLeaveOpen(true)
    })
    return () => setLeaveHandler(null)
  }, [setLeaveHandler])

  // Open/close native <dialog> via showModal() / close()
  useEffect(() => {
    const dialog = leaveDialogRef.current
    if (!dialog) return
    if (isLeavePromptOpen) {
      if (!dialog.open) {
        dialog.showModal()
        stayButtonRef.current?.focus()
      }
    } else if (dialog.open) {
      dialog.close()
      dialog.returnValue = ''
    }
  }, [isLeavePromptOpen])

  const handleStayInSession = useCallback(() => {
    pendingCustomLeaveRef.current = null
    setCustomLeaveOpen(false)
    if (blocker.state === 'blocked') {
      blocker.reset()
    }
  }, [blocker])

  const handleConfirmCloseSession = useCallback(async () => {
    setReleasingSession(true)
    const customCallback = pendingCustomLeaveRef.current
    pendingCustomLeaveRef.current = null
    await releaseHoldAsync()
    setReleasingSession(false)
    setCustomLeaveOpen(false)
    if (blocker.state === 'blocked') {
      blocker.proceed()
    } else if (customCallback) {
      customCallback()
    } else {
      navigate('/services')
    }
  }, [blocker, navigate, releaseHoldAsync])

  const handleOpenClosePrompt = useCallback(() => {
    if (!holdRef.current?.holdId || isBookedRef.current) {
      navigate('/services')
      return
    }
    pendingCustomLeaveRef.current = () => navigate('/services')
    setCustomLeaveOpen(true)
  }, [navigate])

  // Prompt user before closing browser tab, refreshing, or navigating outside when timer is active
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (holdRef.current?.holdId && !isBookedRef.current) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    const handlePageHide = () => {
      releaseHoldBeacon()
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    window.addEventListener('pagehide', handlePageHide)

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload)
      window.removeEventListener('pagehide', handlePageHide)
      releaseHoldBeacon()
      useBookingStore.getState().clearHold()
    }
  }, [releaseHoldBeacon])

  // Clear stale hold on initial mount
  useEffect(() => {
    clearHold()
  }, [clearHold])

  // Fetch Settings
  useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL}/api/settings`)
      .then(res => res.json())
      .then(data => {
        if (data['80g_minimum_amount']) setExemptionLimit(Number(data['80g_minimum_amount']))
      })
      .catch(console.error)
  }, [])

  // Fetch selected service details
  useEffect(() => {
    async function fetchService() {
      try {
        const { data } = await api.get('/api/bookings/services')
        const svc = data.find(s => s.id === serviceId)
        if (svc) {
          setServiceDetails(svc)
          const initialSession = (svc.sessions && svc.sessions.length > 0) ? svc.sessions[0] : 'Morning'
          setFormData(f => ({ ...f, session: initialSession }))
        }
      } catch (e) {
        console.error(e)
      }
    }
    fetchService()
  }, [serviceId])

  const fetchMonthAvailability = useCallback(async (targetMonth = currentMonthRef.current) => {
    if (!serviceId || !targetMonth) return
    const year = targetMonth.getFullYear()
    const month = targetMonth.getMonth() + 1
    try {
      const res = await api.get(`/api/bookings/month-availability?service_id=${serviceId}&year=${year}&month=${month}`)
      if (res.data) {
        setMonthAvailability(res.data)
      }
    } catch (e) {
      console.error('Failed to load month availability', e)
    }
  }, [serviceId])

  const fetchDateAvailability = useCallback(async (targetDate = selectedDateRef.current, { silent = false } = {}) => {
    if (!targetDate || !serviceId) return
    if (!silent) {
      setFetchingAvailability(true)
      setScreenError(null)
    }
    try {
      const { data } = await api.get(`/api/bookings/availability?service_id=${serviceId}&date=${targetDate}`)
      setAvailability(data)

      const sessions = Object.keys(data)
      const currentSess = selectedSessionRef.current
      if (sessions.length > 0 && (!currentSess || !sessions.includes(currentSess) || (data[currentSess] <= 0 && sessions.some(s => data[s] > 0)))) {
        const firstAvail = sessions.find(s => data[s] > 0) || sessions[0]
        setFormData(f => ({ ...f, session: firstAvail }))
      }
    } catch (e) {
      if (!silent) {
        setScreenError('Failed to fetch real-time session availability for this date.')
      }
    } finally {
      if (!silent) {
        setFetchingAvailability(false)
      }
    }
  }, [serviceId])

  const refreshLiveAvailability = useCallback(async ({ silent = true } = {}) => {
    await Promise.all([
      fetchMonthAvailability(currentMonthRef.current),
      selectedDateRef.current ? fetchDateAvailability(selectedDateRef.current, { silent }) : Promise.resolve(),
    ])
  }, [fetchMonthAvailability, fetchDateAvailability])

  const handleHoldExpired = useCallback(async (expiredHold) => {
    if (!expiredHold?.holdId || isBookedRef.current) return
    holdRef.current = null
    setCustomLeaveOpen(false)
    if (blocker.state === 'blocked') {
      blocker.reset()
    }
    try {
      await api.post('/api/bookings/release_hold', { hold_id: expiredHold.holdId })
    } catch (e) {
      console.error('Failed to release expired hold', e)
    }
    setStep(1)
    setScreenError('Your 10-minute slot hold ended without payment, so the slot has been released and is available again.')
    toast.info('Slot hold expired — the slot is available again.')
    await refreshLiveAvailability({ silent: true })
  }, [blocker, refreshLiveAvailability])

  // Fetch Month Availability whenever calendar month or service changes
  useEffect(() => {
    fetchMonthAvailability(currentCalendarMonth)
  }, [fetchMonthAvailability, currentCalendarMonth])

  // Fetch slot availability when selected date changes
  useEffect(() => {
    if (formData.date) {
      fetchDateAvailability(formData.date, { silent: false })
    }
  }, [formData.date, fetchDateAvailability])

  // Real-time calendar & slot availability sync on Step 1 (no page refresh needed)
  useEffect(() => {
    if (step !== 1 || !serviceId) return

    refreshLiveAvailability({ silent: true })

    const pollInterval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshLiveAvailability({ silent: true })
      }
    }, 3000)

    const handleVisibleOrFocus = () => {
      if (document.visibilityState === 'visible') {
        refreshLiveAvailability({ silent: true })
      }
    }
    window.addEventListener('focus', handleVisibleOrFocus)
    document.addEventListener('visibilitychange', handleVisibleOrFocus)

    return () => {
      clearInterval(pollInterval)
      window.removeEventListener('focus', handleVisibleOrFocus)
      document.removeEventListener('visibilitychange', handleVisibleOrFocus)
    }
  }, [step, serviceId, refreshLiveAvailability])

  if (!session) {
    return (
      <div className="min-h-dvh flex flex-col">
        <Header />
        <main id="main-content" tabIndex={-1} className="min-h-[calc(100dvh-3rem)] flex items-center justify-center pt-10 pb-6 px-4">
          <div className="surface-card text-center space-y-4 p-8 rounded-[24px] max-w-sm w-full">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--surface-subtle)] surface-hairline flex items-center justify-center text-[var(--accent)]">
              <Landmark size={30} aria-hidden="true" />
            </div>
            <h1 className="section-title font-serif text-2xl font-bold text-[var(--ink)]">Devotee Login Required</h1>
            <p className="text-xs text-[var(--ink-secondary)]">Please sign in to proceed with your sacred seva booking.</p>
            <div className="pt-2 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => useAuthStore.getState().openAuthModal('login')}
                className="pressable w-full py-2.5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold text-sm shadow-sm cursor-pointer"
              >
                Sign In / Register
              </button>
              <button
                type="button"
                onClick={() => navigate('/services')}
                className="pressable text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] underline py-1 cursor-pointer"
              >
                Back to Services
              </button>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    )
  }

  const isOnlineArchanai = serviceDetails?.name?.toLowerCase().includes('archanai (online)')
  const isSponsorshipService =
    serviceDetails?.name?.toLowerCase().includes('annadhanam') ||
    serviceDetails?.name?.toLowerCase().includes('meals') ||
    serviceDetails?.category?.toLowerCase() === 'annadhanam'

  const accountHolderName = (
    profile?.full_name ||
    user?.user_metadata?.full_name ||
    session?.user?.user_metadata?.full_name ||
    ''
  ).trim()
  const accountHolderEmail = (
    profile?.email ||
    user?.email ||
    session?.user?.email ||
    ''
  ).trim()
  const accountHolderAgeRaw =
    profile?.age ??
    user?.user_metadata?.age ??
    session?.user?.user_metadata?.age ??
    ''
  const accountHolderAge = accountHolderAgeRaw ? String(accountHolderAgeRaw) : ''
  const accountHolderPhone = parsePhoneWithCountry(
    profile?.phone ||
    user?.user_metadata?.phone ||
    session?.user?.user_metadata?.phone ||
    ''
  )

  const markFieldTouched = (index, field) => {
    setTouchedFields((prev) => ({ ...prev, [`${index}-${field}`]: true }))
  }

  const updatePersonField = (index, patch) => {
    setFormData((prev) => {
      const nextPersons = [...prev.persons]
      nextPersons[index] = { ...(nextPersons[index] || createEmptyDevotee(index)), ...patch }
      return { ...prev, persons: nextPersons }
    })
    if (
      index === 0 &&
      sameAsAccountHolder &&
      ('fullName' in patch || 'email' in patch || 'phone' in patch || 'countryCode' in patch || 'countryIso' in patch)
    ) {
      setSameAsAccountHolder(false)
    }
  }

  const handleToggleSameAsAccount = (checked) => {
    if (checked) {
      if (!sameAsAccountHolder) {
        manualPrimaryDraftRef.current = { ...(formData.persons[0] || createEmptyDevotee(0)) }
      }
      setSameAsAccountHolder(true)
      setFormData((prev) => {
        const nextPersons = [...prev.persons]
        const currentFirst = nextPersons[0] || createEmptyDevotee(0)
        nextPersons[0] = {
          ...currentFirst,
          fullName: accountHolderName,
          email: accountHolderEmail,
          age: accountHolderAge || currentFirst.age || '',
          countryIso: accountHolderPhone.countryIso,
          countryCode: accountHolderPhone.countryCode,
          phone: accountHolderPhone.phone,
          relation: 'Self',
        }
        return { ...prev, persons: nextPersons }
      })
      setTouchedFields((prev) => ({
        ...prev,
        '0-fullName': false,
        '0-age': false,
        '0-phone': false,
        '0-email': false,
      }))
    } else {
      setSameAsAccountHolder(false)
      const restored = manualPrimaryDraftRef.current || createEmptyDevotee(0)
      setFormData((prev) => {
        const nextPersons = [...prev.persons]
        nextPersons[0] = { ...restored, relation: 'Self' }
        return { ...prev, persons: nextPersons }
      })
      setTouchedFields((prev) => ({
        ...prev,
        '0-fullName': false,
        '0-age': false,
        '0-phone': false,
        '0-email': false,
      }))
    }
  }

  const handleStep2Submit = (e) => {
    e.preventDefault()
    setScreenError(null)
    setStep2SubmitAttempted(true)

    const count = isSponsorshipService ? 1 : formData.numPersons
    const requiredFieldsBase = ['fullName', 'age', 'phone', 'email']
    for (let i = 0; i < count; i++) {
      const person = formData.persons[i] || {}
      const fields = !isSponsorshipService && i > 0
        ? [...requiredFieldsBase, 'relation']
        : requiredFieldsBase
      for (const field of fields) {
        const err = getDevoteeFieldError(person, i, field, isSponsorshipService)
        if (err) {
          const who = isSponsorshipService ? 'Primary Devotee' : `Devotee ${i + 1}`
          const fullMsg = `${who}: ${err}`
          setScreenError(fullMsg)
          toast.error(fullMsg)
          requestAnimationFrame(() => {
            document.getElementById(`devotee-${i}-${field}`)?.focus()
          })
          return
        }
      }
    }
    setStep(3)
  }

  const handlePlaceHold = async () => {
    setScreenError(null)
    if (isOnlineArchanai && !onlineArchanaiAck) {
      setScreenError('Please acknowledge the in-absentia Online Archanai confirmation before proceeding.')
      return
    }
    if (!formData.date) {
      setScreenError('Please select a booking date from the calendar.')
      return
    }
    if (!formData.session) {
      setScreenError('Please select a session timing.')
      return
    }

    setLoading(true)
    try {
      // If user went back to Step 1 and re-picks a date/session, release the prior hold cleanly
      if (holdRef.current?.holdId) {
        await releaseHoldAsync()
      }
      const { data } = await api.post('/api/bookings/hold', {
        service_id: serviceId,
        user_id: session.user.id,
        date: formData.date,
        session: formData.session,
        slot_capacity: 1
      })
      const nextHold = {
        holdId: data.hold_id,
        serviceId,
        date: formData.date,
        session: formData.session,
        expiresAt: data.expires_at,
        serverNow: data.server_now,
      }
      holdRef.current = nextHold
      setHold(nextHold, handleHoldExpired)
      setStep(2)
    } catch (err) {
      const detail = err.response?.data?.detail
      const msg = Array.isArray(detail)
        ? detail.map(d => d.msg).join(', ')
        : detail || 'This slot is no longer available. Please select another date or session.'
      setScreenError(msg)
      toast.error(msg)
      await refreshLiveAvailability({ silent: true })
    } finally {
      setLoading(false)
    }
  }

  const handleBackToStep1 = useCallback(async () => {
    setLoading(true)
    setScreenError(null)
    await releaseHoldAsync()
    setStep(1)
    await refreshLiveAvailability({ silent: false })
    setLoading(false)
  }, [releaseHoldAsync, refreshLiveAvailability])

  const handlePay = async () => {
    setScreenError(null)
    if (!hold?.holdId) {
      setScreenError('Your 10-minute slot hold has expired or is invalid. Please return to Step 1 and select your slot again.')
      return
    }

    setLoading(true)
    try {
      const activePersons = (isSponsorshipService ? [formData.persons[0]] : formData.persons).map((p, idx) => ({
        fullName: (p?.fullName || '').trim(),
        age: parseInt(p?.age, 10),
        phone: formatPhoneForStorage(p?.countryCode || '+91', p?.phone || ''),
        email: (p?.email || '').trim(),
        relation: idx === 0 ? (p?.relation || 'Self') : (p?.relation || '').trim(),
      }))

      const { data } = await api.post('/api/bookings/create', {
        service_id: serviceId,
        user_id: session.user.id,
        hold_id: hold.holdId,
        date: formData.date,
        session: formData.session,
        num_persons: isSponsorshipService ? 1 : formData.numPersons,
        persons: activePersons,
      })

      try {
        const extRes = await api.post('/api/bookings/extend_hold', { hold_id: hold.holdId })
        if (extRes.data?.expires_at) {
          setHold({
            ...hold,
            expiresAt: extRes.data.expires_at,
            serverNow: extRes.data.server_now,
          }, handleHoldExpired)
        }
      } catch (e) {}

      const rzp = new window.Razorpay({
        key: import.meta.env.VITE_RAZORPAY_KEY_ID,
        order_id: data.razorpay_order_id,
        amount: data.amount_rupees * 100,
        currency: 'INR',
        name: 'Arulmigu Manakula Vinayagar Devasthanam',
        description: `${serviceDetails?.name || 'Seva'} Booking`,
        handler: async (response) => {
          try {
            const res = await api.post('/api/bookings/verify', {
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_signature: response.razorpay_signature
            })
            // Update synchronous refs first so navigating to /booking/success doesn't trip useBlocker
            isBookedRef.current = true
            holdRef.current = null
            setIsBooked(true)
            clearHold()
            toast.success('Seva booking payment successful!')

            if (data.amount_rupees >= exemptionLimit && res.data.id) {
              setTxDetails({ id: res.data.id, reference: res.data.reference, amount_rupees: data.amount_rupees })
              setShowModal(true)
            } else {
              navigate('/booking/success', { state: { bookingId: res.data.reference } })
            }
          } catch (e) {
            console.error('Verify failed', e)
            isBookedRef.current = true
            holdRef.current = null
            setIsBooked(true)
            clearHold()
            setScreenError('Payment was recorded but verification is taking longer. Redirecting to receipt.')
            navigate('/booking/success', { state: { bookingId: data.booking_id } })
          }
        },
        modal: {
          ondismiss: () => {
            setScreenError('Payment checkout was closed. You can complete the payment before the slot timer expires.')
            api.put(`/api/bookings/${data.booking_id}/cancel`).catch(console.error)
          }
        },
      })
      rzp.open()
    } catch (err) {
      const detail = err.response?.data?.detail
      const msg = Array.isArray(detail)
        ? detail.map(d => `${d.loc?.join('.')}: ${d.msg}`).join(', ')
        : detail || 'Payment initiation failed. Please check the fields and try again.'
      setScreenError(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  const selectedSessionAvailable =
    formData.date && availability && formData.session
      ? availability[formData.session]
      : null
  const isSelectedSlotUnavailable =
    typeof selectedSessionAvailable === 'number' && selectedSessionAvailable <= 0

  const operatingDaysText = serviceDetails?.available_days && serviceDetails.available_days.length < 7
    ? serviceDetails.available_days.map(d => DAY_NAMES[d]).join(', ')
    : 'All Days (Monday - Sunday)'

  const remainingMins = Math.floor(secondsLeft / 60)
  const remainingSecs = (secondsLeft % 60).toString().padStart(2, '0')

  return (
    <div className="min-h-dvh flex flex-col">
      <Header />

      <main id="main-content" tabIndex={-1} className="min-h-[calc(100dvh-3rem)] flex items-center justify-center pt-10 pb-8 px-4 sm:px-6">
        <div className="w-full max-w-7xl mx-auto space-y-5">

          {/* Compact Top Bar: Back Link + Inline Stepper + Countdown Hold Timer */}
          <div className="surface-card rounded-[20px] px-5 py-3 flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/services"
              className="pressable inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink)] px-3 py-1.5 rounded-full bg-[var(--surface-subtle)] surface-hairline"
            >
              <ChevronLeft size={15} aria-hidden="true" />
              <span>All Services</span>
            </Link>

            <nav aria-label="Booking progress" className="flex items-center gap-2 sm:gap-5">
              {STEPS.map((s, idx) => {
                const Icon = s.icon
                const isDone = step > s.id
                const isCurrent = step === s.id
                return (
                  <React.Fragment key={s.id}>
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                          isDone || isCurrent
                            ? 'bg-[var(--accent)] text-white shadow-sm'
                            : 'bg-[var(--surface)] surface-hairline text-[var(--ink-muted)]'
                        }`}
                      >
                        {isDone ? <CheckCircle2 size={15} aria-hidden="true" /> : <Icon size={14} aria-hidden="true" />}
                      </span>
                      <span
                        className={`text-xs sm:text-sm font-semibold hidden sm:inline ${
                          isCurrent ? 'text-[var(--ink)]' : 'text-[var(--ink-muted)]'
                        }`}
                      >
                        {s.label}
                      </span>
                    </div>
                    {idx < STEPS.length - 1 && (
                      <span className="w-4 sm:w-10 h-px bg-[var(--border-subtle)]" aria-hidden="true" />
                    )}
                  </React.Fragment>
                )
              })}
            </nav>

            <div className="min-w-[150px] flex justify-end">
              {hold ? (
                <CountdownTimer onRequestClose={handleOpenClosePrompt} />
              ) : (
                <span className="text-xs font-medium text-[var(--ink-muted)] hidden md:inline">
                  10-min slot hold begins on next step
                </span>
              )}
            </div>
          </div>

          {/* Two-Column Above-the-Fold Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">

            {/* Left Column: Selected Seva Summary, Guidelines & Error Banner */}
            <aside className="lg:col-span-4 space-y-4">
              {serviceDetails && (
                <div className="surface-card rounded-[24px] p-5 space-y-3.5">
                  <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-white bg-[var(--ink)] px-3 py-0.5 rounded-full">
                          {formatCategory(serviceDetails.category)} Seva
                        </span>
                        {isSponsorshipService && (
                          <span className="text-xs font-semibold text-emerald-800 bg-emerald-600/12 px-2.5 py-0.5 rounded-full">
                            Sponsorship
                          </span>
                        )}
                      </div>
                      <h1 className="section-title text-xl sm:text-2xl font-serif font-bold text-[var(--ink)] mt-2 leading-snug">
                        {serviceDetails.name}
                      </h1>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-[11px] text-[var(--ink-muted)] block uppercase tracking-wider font-semibold">
                        Offering
                      </span>
                      <span className="text-2xl sm:text-3xl font-serif font-bold text-[var(--temple-green)] tabular-nums">
                        ₹{serviceDetails.price_rupees?.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  {/* Chosen Parameters */}
                  <div className="grid grid-cols-2 lg:grid-cols-1 gap-2 text-xs sm:text-sm">
                    <div className="surface-tile p-2.5 px-3 rounded-xl flex items-center justify-between gap-2">
                      <span className="text-[var(--ink-muted)] text-[11px] uppercase font-semibold tracking-wider">Booking Date</span>
                      <span className="font-semibold text-[var(--ink)] tabular-nums text-right">
                        {formData.date ? format(new Date(formData.date), 'dd MMM yyyy (EEE)') : 'Not selected'}
                      </span>
                    </div>
                    <div className="surface-tile p-2.5 px-3 rounded-xl flex items-center justify-between gap-2">
                      <span className="text-[var(--ink-muted)] text-[11px] uppercase font-semibold tracking-wider">Session Timing</span>
                      <span className="font-semibold text-[var(--ink)] capitalize text-right">
                        {formData.session || 'Select timing'}
                      </span>
                    </div>
                    <div className="surface-tile p-2.5 px-3 rounded-xl flex items-center justify-between gap-2 col-span-2 lg:col-span-1">
                      <span className="text-[var(--ink-muted)] text-[11px] uppercase font-semibold tracking-wider">Devotees</span>
                      <span className="font-semibold text-[var(--ink)] tabular-nums text-right">
                        {isSponsorshipService ? '1 Sponsor' : `${formData.numPersons} ${formData.numPersons === 1 ? 'Person' : 'Persons'}`}
                      </span>
                    </div>
                  </div>

                  {/* Criteria Note */}
                  <div className="text-xs text-[var(--ink-secondary)] flex items-start gap-2 pt-2.5 border-t border-[var(--border-subtle)] leading-relaxed">
                    <Info size={14} className="text-[var(--accent)] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      <strong>Days:</strong> {operatingDaysText}. (Book at least {formatAdvanceDays(serviceDetails.advance_days || 1)}).
                    </span>
                  </div>
                </div>
              )}

              {/* Compact Seva & Counter Guidelines Card */}
              <div className="surface-card rounded-[24px] p-5 space-y-2.5">
                <div className="flex items-center gap-2.5 border-b border-[var(--border-subtle)] pb-2.5">
                  <div className="w-7 h-7 rounded-lg bg-[var(--surface-subtle)] surface-hairline flex items-center justify-center p-1 shrink-0">
                    <img src={templeIcon} alt="" aria-hidden="true" width={20} height={20} className="w-full h-full object-contain" />
                  </div>
                  <h2 className="text-sm font-serif font-bold text-[var(--ink)]">
                    Seva &amp; Counter Guidelines
                  </h2>
                </div>
                <ul className="space-y-2 text-xs text-[var(--ink-secondary)] leading-relaxed">
                  <li className="flex items-start gap-2">
                    <Clock size={14} className="text-[var(--accent)] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      {isOnlineArchanai
                        ? 'In-absentia ritual: Priests perform this Archanai in your name and notify you once done.'
                        : 'Temple Counter: Please report 30 minutes prior to the session with your receipt.'}
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <FileText size={14} className="text-[var(--temple-green)] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Instant PDF e-receipt sent to your email and saved in your Devotee Dashboard.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 size={14} className="text-[var(--ink-muted)] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Traditional South Indian attire applies; seva offerings are non-refundable once confirmed.</span>
                  </li>
                </ul>
              </div>

              {screenError && (
                <div className="p-3.5 bg-red-50 border border-red-200 rounded-2xl flex items-start justify-between gap-2.5 text-xs text-red-800 shadow-xs">
                  <div className="flex items-start gap-2">
                    <AlertCircle size={16} className="text-red-500 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <h2 className="font-bold text-red-900 text-xs">Action Required</h2>
                      <p className="mt-0.5 leading-relaxed">{screenError}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScreenError(null)}
                    aria-label="Dismiss error message"
                    className="text-red-400 hover:text-red-700 p-0.5 cursor-pointer"
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </div>
              )}
            </aside>

            {/* Right Column: Active Step Panel */}
            <div className="lg:col-span-8 surface-card rounded-[24px] p-5 sm:p-6">
              <AnimatePresence mode="wait">

                {/* STEP 1: DATE & SESSION SELECTOR (Calendar left + Timing & Buttons right — fits cleanly above fold) */}
                {step === 1 && (
                  <motion.div
                    key="s1"
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -16 }}
                    className="space-y-4 h-full flex flex-col justify-between"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 border-b border-[var(--border-subtle)] pb-3">
                      <div>
                        <h2 className="section-title font-serif text-2xl sm:text-[26px] font-bold text-[var(--ink)]">
                          Select Date &amp; Session
                        </h2>
                        <p className="text-xs sm:text-sm text-[var(--ink-muted)] mt-0.5">
                          Dates marked in <strong className="text-[var(--temple-green)]">Green</strong> are free &amp; available.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch flex-1">
                      {/* Left: Integrated Calendar + Legend */}
                      <div className="md:col-span-7 flex flex-col justify-between gap-2.5">
                        <div className="space-y-2 flex-1 flex flex-col">
                          <span className="text-xs sm:text-sm font-semibold text-[var(--ink)] block">Seva Date *</span>
                          <div className="booking-datepicker surface-tile rounded-2xl p-3 flex-1 flex items-center justify-center">
                            <DatePicker
                              selected={formData.date ? new Date(formData.date) : null}
                              onChange={(date) => {
                                setScreenError(null)
                                setFormData(f => ({ ...f, date: date ? format(date, 'yyyy-MM-dd') : '' }))
                              }}
                              onMonthChange={(d) => setCurrentCalendarMonth(d)}
                              minDate={addDays(new Date(), serviceDetails?.advance_days || 1)}
                              inline
                              filterDate={(date) => {
                                const dateStr = format(date, 'yyyy-MM-dd')
                                const status = monthAvailability[dateStr]
                                return status === 'free'
                              }}
                              renderDayContents={(day, date) => {
                                const dateStr = format(date, 'yyyy-MM-dd')
                                const status = monthAvailability[dateStr]
                                let indicatorClass = ''
                                if (status === 'free') indicatorClass = 'bg-temple-green'
                                else if (status === 'booked') indicatorClass = 'bg-red-500'
                                else if (status === 'blocked') indicatorClass = 'bg-gray-300'

                                return (
                                  <div className="flex flex-col items-center justify-center relative py-0.5">
                                    <span className="text-[13px] font-medium">{day}</span>
                                    {status && (
                                      <span className={`w-1.5 h-1.5 rounded-full ${indicatorClass} mt-0.5`} />
                                    )}
                                  </div>
                                )
                              }}
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-[var(--ink-muted)]">
                          <span className="flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-temple-green" />
                            <strong className="text-[var(--temple-green)]">Free</strong>
                          </span>
                          <span className="flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
                            <strong className="text-red-600">Booked</strong>
                          </span>
                          <span className="flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-gray-400" />
                            <span>Closed</span>
                          </span>
                        </div>
                      </div>

                      {/* Right: Session Timing + Notice + Action Buttons (always visible without scrolling) */}
                      <div className="md:col-span-5 flex flex-col justify-between gap-4">
                        <div className="space-y-3.5">
                          <div className="space-y-2">
                            <label htmlFor="booking-session-timing" className="text-xs sm:text-sm font-semibold text-[var(--ink)] block">
                              Session Timing *
                            </label>
                            <select
                              id="booking-session-timing"
                              value={formData.session}
                              onChange={(e) => setFormData(f => ({ ...f, session: e.target.value }))}
                              disabled={fetchingAvailability || !formData.date}
                              className="field-control w-full px-3.5 rounded-xl text-sm disabled:opacity-50"
                            >
                              {fetchingAvailability ? (
                                <option>Checking availability...</option>
                              ) : !formData.date ? (
                                <option>Please select a date first</option>
                              ) : (serviceDetails?.sessions || ['Morning', 'Evening']).map(sess => {
                                const available = availability?.[sess]
                                const isBlocked = available === -1
                                const isFull = available === 0
                                return (
                                  <option key={sess} value={sess} disabled={isFull || isBlocked}>
                                    {sess} {availability ? (isBlocked ? '(Blocked)' : isFull ? '(Full)' : `(${available} available)`) : ''}
                                  </option>
                                )
                              })}
                            </select>
                          </div>

                          <div className="surface-tile rounded-xl p-3.5 text-xs sm:text-[13px] space-y-1">
                            <p className="font-semibold text-[var(--ink)]">
                              {!formData.date
                                ? 'Pick an Available Date'
                                : isSelectedSlotUnavailable
                                ? 'Slot Currently Held / Booked'
                                : 'Slot Ready to Lock'}
                            </p>
                            <p className="text-[var(--ink-secondary)] leading-relaxed">
                              {!formData.date
                                ? 'Tap any green date on the calendar to load live session availability and unlock the timing selector.'
                                : isSelectedSlotUnavailable
                                ? `${formData.session} on ${format(new Date(formData.date), 'dd MMM yyyy')} is currently booked or held by another devotee. Pick another slot or wait if they exit.`
                                : `Continuing holds ${formData.session} on ${format(new Date(formData.date), 'dd MMM yyyy')} for 10 minutes while you enter devotee details.`}
                            </p>
                          </div>

                          {isOnlineArchanai ? (
                            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2 text-xs text-amber-900">
                              <p className="font-semibold">Online Archanai Notice</p>
                              <p className="leading-relaxed">
                                {serviceDetails?.post_booking_info ||
                                  'Temple priests will perform the Archanai in your name in absentia and notify you once completed.'}
                              </p>
                              <label className="flex items-start gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={onlineArchanaiAck}
                                  onChange={(e) => setOnlineArchanaiAck(e.target.checked)}
                                  className="mt-0.5 accent-[var(--accent)] rounded"
                                />
                                <span className="font-medium">I understand and wish to proceed.</span>
                              </label>
                            </div>
                          ) : (
                            <div className="surface-tile rounded-xl p-3.5 text-xs space-y-1.5">
                              <p className="font-semibold text-[var(--ink)]">How Booking Works</p>
                              <ul className="space-y-1 text-[var(--ink-secondary)]">
                                <li>1. Slot locks for 10 mins when you proceed</li>
                                <li>2. Enter devotee details &amp; review offering</li>
                                <li>3. Receive instant PDF receipt via email</li>
                              </ul>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-col gap-2.5 pt-1">
                          <button
                            type="button"
                            onClick={handlePlaceHold}
                            disabled={loading || fetchingAvailability || !formData.date || !formData.session || isSelectedSlotUnavailable || (isOnlineArchanai && !onlineArchanaiAck)}
                            className="pressable w-full py-3 px-4 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm sm:text-base font-semibold shadow-sm disabled:opacity-50 flex justify-center items-center gap-2 cursor-pointer"
                          >
                            {loading ? (
                              <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                            ) : (
                              <>
                                <span>Proceed to Details</span>
                                <ChevronRight size={17} aria-hidden="true" />
                              </>
                            )}
                          </button>

                          <Link
                            to="/services"
                            className="pressable w-full py-2.5 px-4 rounded-xl bg-[var(--surface-subtle)] surface-hairline text-xs sm:text-sm font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink)] flex items-center justify-center gap-1.5"
                          >
                            <ChevronLeft size={15} aria-hidden="true" />
                            <span>Back to Services</span>
                          </Link>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* STEP 2: DEVOTEE DETAILS */}
                {step === 2 && (
                  <motion.form
                    key="s2"
                    noValidate
                    onSubmit={handleStep2Submit}
                    aria-label={isSponsorshipService ? 'Devotee and Sponsor Details' : 'Devotee Information'}
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -16 }}
                    className="space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                      <div>
                        <h2 className="section-title font-serif text-xl sm:text-2xl font-bold text-[var(--ink)]">
                          {isSponsorshipService ? 'Devotee / Sponsor Details' : 'Devotee Information'}
                        </h2>
                        <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                          {isSponsorshipService
                            ? 'Name, age, phone number, and email address are required for the primary devotee.'
                            : 'Name, age, phone number, and email address are required for every devotee.'}
                        </p>
                      </div>

                      {!isSponsorshipService && (
                        <div className="flex items-center gap-2 shrink-0">
                          <label htmlFor="booking-num-devotees" className="text-xs font-semibold text-[var(--ink)]">
                            Devotees:
                          </label>
                          <select
                            id="booking-num-devotees"
                            value={formData.numPersons}
                            onChange={(e) => {
                              const n = parseInt(e.target.value, 10)
                              setFormData((f) => ({
                                ...f,
                                numPersons: n,
                                persons: Array.from(
                                  { length: n },
                                  (_, idx) => f.persons[idx] || createEmptyDevotee(idx)
                                ),
                              }))
                            }}
                            className="field-control px-3 rounded-xl text-xs"
                          >
                            {Array.from({ length: serviceDetails?.max_persons || 5 }, (_, idx) => idx + 1).map(n => (
                              <option key={n} value={n}>{n} {n > 1 ? 'Devotees' : 'Devotee'}</option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    {!hold && (
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                        Your slot hold expired. Go back to Step 1 to lock your slot again before paying.
                      </div>
                    )}

                    <div className="space-y-3">
                      {(isSponsorshipService ? [formData.persons[0] || createEmptyDevotee(0)] : formData.persons).map((p, i) => {
                        const phoneRule = getPhoneRule(p.countryIso || p.countryCode || '+91')
                        const showErr = (field) => {
                          if (!step2SubmitAttempted && !touchedFields[`${i}-${field}`]) return null
                          return getDevoteeFieldError(p, i, field, isSponsorshipService)
                        }
                        const nameErr = showErr('fullName')
                        const ageErr = showErr('age')
                        const phoneErr = showErr('phone')
                        const emailErr = showErr('email')
                        const relationErr = showErr('relation')

                        return (
                          <fieldset key={i} className="p-3.5 surface-tile rounded-2xl space-y-3 border-0 m-0 min-w-0">
                            <legend className="sr-only">
                              {isSponsorshipService
                                ? 'Sponsor / Primary Devotee Details'
                                : `Devotee ${i + 1} ${i === 0 ? '(Primary Contact)' : ''}`}
                            </legend>
                            <div className="flex justify-between items-center border-b border-[var(--border-subtle)] pb-1.5" aria-hidden="true">
                              <span className="text-xs font-bold text-[var(--ink)]">
                                {isSponsorshipService
                                  ? 'Sponsor / Primary Devotee Details'
                                  : `Devotee ${i + 1} ${i === 0 ? '(Primary Contact)' : ''}`}
                              </span>
                              <span className="text-[10px] text-[var(--temple-green)] font-semibold bg-[var(--surface)] px-2 py-0.5 rounded-full surface-hairline">
                                {i === 0 ? 'Primary' : `Person ${i + 1}`}
                              </span>
                            </div>

                            {i === 0 && (
                              <label
                                htmlFor="devotee-0-same-as-account"
                                className="rounded-xl bg-[var(--surface)] surface-hairline px-3 py-2.5 flex items-center justify-between gap-3 cursor-pointer select-none"
                              >
                                <span className="space-y-0.5">
                                  <span className="text-xs font-semibold text-[var(--ink)] block">
                                    Same as account holder?
                                  </span>
                                  <span id="devotee-0-same-help" className="text-[11px] text-[var(--ink-muted)] leading-snug block">
                                    {sameAsAccountHolder
                                      ? `Filled from ${accountHolderName || accountHolderEmail || 'your account'}${
                                          !accountHolderAge && !accountHolderPhone.phone
                                            ? ' — enter Age and Phone below.'
                                            : !accountHolderAge
                                            ? ' — enter Age below.'
                                            : !accountHolderPhone.phone
                                            ? ' — enter Phone below.'
                                            : '.'
                                        }`
                                      : `Turn on to auto-fill with ${accountHolderName || accountHolderEmail || 'your account'}'s details, or leave off to enter manually.`}
                                  </span>
                                </span>
                                <span className="relative inline-flex items-center gap-2 shrink-0">
                                  <input
                                    id="devotee-0-same-as-account"
                                    type="checkbox"
                                    role="switch"
                                    aria-checked={sameAsAccountHolder}
                                    aria-describedby="devotee-0-same-help"
                                    checked={sameAsAccountHolder}
                                    onChange={(e) => handleToggleSameAsAccount(e.target.checked)}
                                    className="sr-only peer"
                                  />
                                  <span
                                    aria-hidden="true"
                                    className="w-10 h-6 rounded-full bg-gray-300 peer-checked:bg-[var(--temple-green)] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent)] transition-colors relative after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-5 after:h-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:after:translate-x-4"
                                  />
                                  <span className="text-[11px] font-semibold text-[var(--ink-secondary)] min-w-[24px]">
                                    {sameAsAccountHolder ? 'Yes' : 'No'}
                                  </span>
                                </span>
                              </label>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <div>
                                <label htmlFor={`devotee-${i}-fullName`} className="text-xs font-semibold text-[var(--ink)] block">
                                  Full Name <span aria-hidden="true" className="text-red-600">*</span>
                                </label>
                                <input
                                  id={`devotee-${i}-fullName`}
                                  name={`devotee_${i}_fullName`}
                                  type="text"
                                  required
                                  autoComplete={i === 0 && sameAsAccountHolder ? 'name' : 'off'}
                                  placeholder="Full Name (no numbers)"
                                  value={p.fullName || ''}
                                  aria-invalid={nameErr ? 'true' : 'false'}
                                  aria-describedby={nameErr ? `devotee-${i}-fullName-error` : undefined}
                                  onChange={(e) => {
                                    const val = e.target.value.replace(/\d/g, '')
                                    updatePersonField(i, { fullName: val })
                                  }}
                                  onBlur={() => markFieldTouched(i, 'fullName')}
                                  className={`field-control w-full mt-1 px-3 rounded-xl text-sm ${nameErr ? '!border-red-500 !bg-red-50/40' : ''}`}
                                />
                                {nameErr && (
                                  <p id={`devotee-${i}-fullName-error`} className="text-[11px] text-red-700 mt-1 flex items-center gap-1">
                                    <AlertCircle size={12} className="shrink-0" aria-hidden="true" />
                                    <span>{nameErr}</span>
                                  </p>
                                )}
                              </div>

                              <div>
                                <label htmlFor={`devotee-${i}-age`} className="text-xs font-semibold text-[var(--ink)] block">
                                  Age <span aria-hidden="true" className="text-red-600">*</span>
                                </label>
                                <input
                                  id={`devotee-${i}-age`}
                                  name={`devotee_${i}_age`}
                                  type="number"
                                  inputMode="numeric"
                                  min={1}
                                  max={110}
                                  required
                                  placeholder="Age (1–110)"
                                  value={p.age || ''}
                                  aria-invalid={ageErr ? 'true' : 'false'}
                                  aria-describedby={ageErr ? `devotee-${i}-age-error` : undefined}
                                  onChange={(e) => {
                                    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 3)
                                    updatePersonField(i, { age: digitsOnly })
                                  }}
                                  onBlur={() => markFieldTouched(i, 'age')}
                                  className={`field-control w-full mt-1 px-3 rounded-xl text-sm ${ageErr ? '!border-red-500 !bg-red-50/40' : ''}`}
                                />
                                {ageErr && (
                                  <p id={`devotee-${i}-age-error`} className="text-[11px] text-red-700 mt-1 flex items-center gap-1">
                                    <AlertCircle size={12} className="shrink-0" aria-hidden="true" />
                                    <span>{ageErr}</span>
                                  </p>
                                )}
                              </div>

                              <div>
                                <label htmlFor={`devotee-${i}-phone`} className="text-xs font-semibold text-[var(--ink)] block">
                                  Phone Number <span aria-hidden="true" className="text-red-600">*</span>
                                </label>
                                <div className="flex gap-1.5 mt-1">
                                  <select
                                    id={`devotee-${i}-country`}
                                    aria-label={`Country and dialing code for Devotee ${i + 1}`}
                                    value={p.countryIso || getPhoneRule(p.countryCode || '+91').iso}
                                    onChange={(e) => {
                                      const nextIso = e.target.value
                                      const nextRule = getPhoneRule(nextIso)
                                      updatePersonField(i, {
                                        countryIso: nextRule.iso,
                                        countryCode: nextRule.code,
                                        phone: (p.phone || '').slice(0, nextRule.maxDigits),
                                      })
                                    }}
                                    className="field-control px-2 rounded-xl text-xs shrink-0 max-w-[132px] sm:max-w-[148px]"
                                  >
                                    {COUNTRY_PHONE_RULES.map((c) => (
                                      <option key={c.iso} value={c.iso}>{c.label}</option>
                                    ))}
                                  </select>
                                  <input
                                    id={`devotee-${i}-phone`}
                                    name={`devotee_${i}_phone`}
                                    type="tel"
                                    inputMode="numeric"
                                    required
                                    autoComplete={i === 0 && sameAsAccountHolder ? 'tel-national' : 'off'}
                                    maxLength={phoneRule.maxDigits}
                                    placeholder={phoneRule.placeholder}
                                    value={p.phone || ''}
                                    aria-invalid={phoneErr ? 'true' : 'false'}
                                    aria-describedby={phoneErr ? `devotee-${i}-phone-error` : undefined}
                                    onChange={(e) => {
                                      const val = e.target.value.replace(/\D/g, '').slice(0, phoneRule.maxDigits)
                                      updatePersonField(i, { phone: val })
                                    }}
                                    onBlur={() => markFieldTouched(i, 'phone')}
                                    className={`field-control w-full px-3 rounded-xl text-sm ${phoneErr ? '!border-red-500 !bg-red-50/40' : ''}`}
                                  />
                                </div>
                                {phoneErr && (
                                  <p id={`devotee-${i}-phone-error`} className="text-[11px] text-red-700 mt-1 flex items-center gap-1">
                                    <AlertCircle size={12} className="shrink-0" aria-hidden="true" />
                                    <span>{phoneErr}</span>
                                  </p>
                                )}
                              </div>

                              <div>
                                <label htmlFor={`devotee-${i}-email`} className="text-xs font-semibold text-[var(--ink)] block">
                                  Email Address <span aria-hidden="true" className="text-red-600">*</span>
                                </label>
                                <input
                                  id={`devotee-${i}-email`}
                                  name={`devotee_${i}_email`}
                                  type="email"
                                  required
                                  autoComplete={i === 0 && sameAsAccountHolder ? 'email' : 'off'}
                                  autoCapitalize="none"
                                  autoCorrect="off"
                                  spellCheck={false}
                                  placeholder="devotee@example.com"
                                  value={p.email || ''}
                                  aria-invalid={emailErr ? 'true' : 'false'}
                                  aria-describedby={emailErr ? `devotee-${i}-email-error` : undefined}
                                  onChange={(e) => {
                                    updatePersonField(i, { email: e.target.value.replace(/\s/g, '') })
                                  }}
                                  onBlur={() => markFieldTouched(i, 'email')}
                                  className={`field-control w-full mt-1 px-3 rounded-xl text-sm ${emailErr ? '!border-red-500 !bg-red-50/40' : ''}`}
                                />
                                {emailErr && (
                                  <p id={`devotee-${i}-email-error`} className="text-[11px] text-red-700 mt-1 flex items-center gap-1">
                                    <AlertCircle size={12} className="shrink-0" aria-hidden="true" />
                                    <span>{emailErr}</span>
                                  </p>
                                )}
                              </div>

                              {!isSponsorshipService && i > 0 && (
                                <div className="sm:col-span-2">
                                  <label htmlFor={`devotee-${i}-relation`} className="text-xs font-semibold text-[var(--ink)] block">
                                    Relation to Primary Devotee <span aria-hidden="true" className="text-red-600">*</span>
                                  </label>
                                  <input
                                    id={`devotee-${i}-relation`}
                                    name={`devotee_${i}_relation`}
                                    type="text"
                                    required
                                    placeholder="e.g. Spouse, Son, Mother, Friend"
                                    value={p.relation || ''}
                                    aria-invalid={relationErr ? 'true' : 'false'}
                                    aria-describedby={relationErr ? `devotee-${i}-relation-error` : undefined}
                                    onChange={(e) => {
                                      updatePersonField(i, { relation: e.target.value })
                                    }}
                                    onBlur={() => markFieldTouched(i, 'relation')}
                                    className={`field-control w-full mt-1 px-3 rounded-xl text-sm ${relationErr ? '!border-red-500 !bg-red-50/40' : ''}`}
                                  />
                                  {relationErr && (
                                    <p id={`devotee-${i}-relation-error`} className="text-[11px] text-red-700 mt-1 flex items-center gap-1">
                                      <AlertCircle size={12} className="shrink-0" aria-hidden="true" />
                                      <span>{relationErr}</span>
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          </fieldset>
                        )
                      })}
                    </div>

                    <div className="flex gap-3 pt-1">
                      <button
                        type="button"
                        onClick={handleBackToStep1}
                        disabled={loading}
                        className="pressable flex-1 py-2.5 rounded-xl bg-[var(--surface-subtle)] surface-hairline text-[var(--ink)] text-sm font-semibold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <ChevronLeft size={16} aria-hidden="true" />
                        <span>Change Date</span>
                      </button>
                      <button
                        type="submit"
                        className="pressable flex-1 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-semibold flex items-center justify-center gap-1 shadow-sm cursor-pointer"
                      >
                        <span>Review Booking</span>
                        <ChevronRight size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </motion.form>
                )}

                {/* STEP 3: REVIEW & PAY */}
                {step === 3 && (
                  <motion.div
                    key="s3"
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -16 }}
                    className="space-y-4"
                  >
                    <div className="border-b border-[var(--border-subtle)] pb-2.5">
                      <h2 className="section-title font-serif text-xl sm:text-2xl font-bold text-[var(--ink)]">
                        Review Seva Booking
                      </h2>
                      <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                        Confirm your seva details before completing payment.
                      </p>
                    </div>

                    <div className="surface-tile rounded-2xl p-4 space-y-2 text-sm">
                      <div className="flex justify-between items-center border-b border-[var(--border-subtle)] pb-2">
                        <span className="text-[var(--ink-muted)] text-[11px] uppercase font-semibold">Selected Seva</span>
                        <span className="font-bold text-[var(--ink)]">{serviceDetails?.name}</span>
                      </div>
                      <div className="flex justify-between items-center border-b border-[var(--border-subtle)] pb-2">
                        <span className="text-[var(--ink-muted)] text-[11px] uppercase font-semibold">Scheduled Date</span>
                        <span className="font-semibold text-[var(--ink)] tabular-nums">
                          {formData.date ? format(new Date(formData.date), 'EEEE, dd MMMM yyyy') : 'N/A'}
                        </span>
                      </div>
                      <div className="flex justify-between items-center border-b border-[var(--border-subtle)] pb-2">
                        <span className="text-[var(--ink-muted)] text-[11px] uppercase font-semibold">Session Timing</span>
                        <span className="font-semibold text-[var(--ink)] capitalize">{formData.session}</span>
                      </div>
                      <div className="flex justify-between items-center border-b border-[var(--border-subtle)] pb-2">
                        <span className="text-[var(--ink-muted)] text-[11px] uppercase font-semibold">Primary Devotee</span>
                        <span className="font-semibold text-[var(--ink)]">{formData.persons[0]?.fullName}</span>
                      </div>
                      {!isSponsorshipService && formData.numPersons > 1 && (
                        <div className="flex justify-between items-start gap-4 border-b border-[var(--border-subtle)] pb-2">
                          <span className="text-[var(--ink-muted)] text-[11px] uppercase font-semibold shrink-0">
                            Attending ({formData.numPersons})
                          </span>
                          <span className="font-medium text-[var(--ink)] text-right text-xs">
                            {formData.persons.map(p => p.fullName?.trim()).filter(Boolean).join(', ')}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between items-center pt-1">
                        <span className="text-[var(--ink)] font-bold text-sm">Total Seva Offering</span>
                        <span className="font-serif font-bold text-2xl text-[var(--temple-green)] tabular-nums">
                          ₹{serviceDetails?.price_rupees?.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>

                    <div className="border border-amber-200 bg-amber-50/70 rounded-2xl p-3 space-y-2">
                      <button
                        type="button"
                        onClick={() => setShowTerms(t => !t)}
                        className="w-full flex items-center justify-between text-left font-bold text-amber-900 text-xs cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5">
                          <FileText size={14} className="text-amber-700" aria-hidden="true" />
                          <span>Terms &amp; Conditions and Temple Guidelines</span>
                        </span>
                        <span className="text-xs text-amber-700 underline">{showTerms ? 'Hide' : 'View'}</span>
                      </button>

                      {showTerms && (
                        <div className="pt-2 text-xs text-amber-800 space-y-1 border-t border-amber-200/60 leading-relaxed">
                          <p>1. <strong>Non-Refundable:</strong> Seva offerings are non-refundable and non-transferable once payment is completed.</p>
                          <p>2. <strong>Dress Code:</strong> Traditional South Indian temple attire (Dhoti/Kurta for Men; Saree/Salwar for Women).</p>
                          <p>3. <strong>Reporting:</strong> Report at the temple seva counter 30 minutes before the session with your booking reference.</p>
                          <p>4. <strong>Annadhanam Meals:</strong> Sacred prasadam meals are distributed during temple dining hall hours.</p>
                        </div>
                      )}
                    </div>

                    <div className="flex gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => setStep(2)}
                        className="pressable flex-1 py-2.5 rounded-xl bg-[var(--surface-subtle)] surface-hairline text-[var(--ink)] text-sm font-semibold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <ChevronLeft size={16} aria-hidden="true" />
                        <span>Back</span>
                      </button>
                      <button
                        type="button"
                        onClick={handlePay}
                        disabled={loading || !hold}
                        className="pressable flex-1 py-2.5 rounded-xl bg-[var(--temple-green)] hover:bg-[#3d491e] text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-sm disabled:opacity-60 cursor-pointer"
                      >
                        {loading ? (
                          <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                        ) : (
                          <>
                            <Lock size={15} aria-hidden="true" />
                            <span>Pay &amp; Confirm Seva</span>
                          </>
                        )}
                      </button>
                    </div>
                  </motion.div>
                )}

              </AnimatePresence>
            </div>
          </div>
        </div>
      </main>

      {/* Accessible Native Modal Dialog Confirming Session Termination */}
      <dialog
        ref={leaveDialogRef}
        closedby="closerequest"
        aria-labelledby="leave-booking-title"
        aria-describedby="leave-booking-desc"
        onCancel={(e) => {
          e.preventDefault()
          handleStayInSession()
        }}
        className="p-0 m-auto bg-transparent max-w-md w-[calc(100%-2rem)] rounded-[24px]"
      >
        <div className="bg-[var(--surface)] rounded-[24px] p-6 space-y-4 surface-hairline" style={{ boxShadow: 'var(--shadow-modal)' }}>
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 shrink-0 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-[var(--accent)]">
              <Clock size={20} aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h1 id="leave-booking-title" className="section-title font-serif text-xl font-bold text-[var(--ink)]">
                Close Booking Session?
              </h1>
              <p id="leave-booking-desc" className="text-xs sm:text-sm text-[var(--ink-secondary)] leading-relaxed">
                Your slot hold timer is still active{hold ? ` (${remainingMins}:${remainingSecs} remaining)` : ''}.
                Leaving now will release your reserved slot and end this session.
              </p>
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleConfirmCloseSession}
              disabled={releasingSession}
              className="pressable px-4 py-2.5 rounded-full bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-1.5"
            >
              {releasingSession ? (
                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              ) : (
                <span>Yes, Close Session</span>
              )}
            </button>
            <button
              ref={stayButtonRef}
              type="button"
              autoFocus
              onClick={handleStayInSession}
              disabled={releasingSession}
              className="pressable px-5 py-2.5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs sm:text-sm font-semibold shadow-sm cursor-pointer"
            >
              Stay in Booking
            </button>
          </div>
        </div>
      </dialog>

      <ExemptionModal
        isOpen={showModal}
        onClose={() => {
          setShowModal(false)
          navigate('/booking/success', { state: { bookingId: txDetails?.reference } })
        }}
        type="booking"
        entity={txDetails}
        onSuccess={() => {
          setShowModal(false)
          navigate('/booking/success', { state: { bookingId: txDetails?.reference } })
        }}
      />
      <Footer />
    </div>
  )
}
