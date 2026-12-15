import React, { useState, useEffect } from 'react'
import { Routes, Route, NavLink, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  LayoutDashboard, CalendarCheck, Settings2, Users, Bell,
  FileBarChart2, CalendarRange, LogOut, ShieldCheck,
  TrendingUp, IndianRupee, Clock, Home, Shield, HeartHandshake, FileClock, Settings, AlertCircle
} from 'lucide-react'
import { useAuthStore } from '../store'
import logoGold from '../assets/logo-gold.png'
import { supabase } from '../lib/supabaseClient'
import { Loader2 } from 'lucide-react'
import BookingsManager from './admin/BookingsManager'
import ServicesManager from './admin/ServicesManager'
import UserManager from './admin/UserManager'
import RolesManager from './admin/RolesManager'
import CalendarManager from './admin/CalendarManager'
import NoticesManager from './admin/NoticesManager'
import DonationsManager from './admin/DonationsManager'
import AuditLogsManager from './admin/AuditLogsManager'
import ReportsManager from './admin/ReportsManager'
import TaxExemptionsManager from './admin/TaxExemptionsManager'
import SettingsManager from './admin/SettingsManager'

const ADMIN_NAV = [
  { label: 'Dashboard', icon: LayoutDashboard, path: '', perm: 'any' },
  { label: 'Bookings', icon: CalendarCheck, path: 'bookings', perm: 'manage_bookings' },
  { label: 'Services', icon: Settings2, path: 'services', perm: 'manage_services' },
  { label: 'Calendar', icon: CalendarRange, path: 'calendar', perm: 'manage_calendar' },
  { label: 'User Management', icon: Users, path: 'users', perm: 'manage_users' },
  { label: 'Roles & Perms', icon: Shield, path: 'roles', perm: 'manage_roles' },
  { label: 'Audit Logs', icon: FileClock, path: 'audit-logs', perm: 'manage_roles' },
  { label: 'Notices', icon: Bell, path: 'notices', perm: 'manage_notices' },
  { label: 'Donations', icon: HeartHandshake, path: 'donations', perm: 'view_reports' },
  { label: 'Reports', icon: FileBarChart2, path: 'reports', perm: 'view_reports' },
  { label: 'Tax Exemptions', icon: ShieldCheck, path: 'tax-exemptions', perm: 'manage_exemptions' },
  { label: 'Settings', icon: Settings, path: 'settings', perm: 'manage_roles' },
]

function AdminSidebar({ onSignOut, profile, perms }) {
  const visibleNav = ADMIN_NAV.filter(n => n.perm === 'any' || perms?.all || perms?.[n.perm])

  return (
    <aside className="apple-sidebar hidden md:flex">
      <div className="p-4 border-b border-gray-100">
        <div className="flex items-center gap-2.5">
          <img src={logoGold} alt="Temple" className="w-8 h-8 object-contain" />
          <div>
            <p className="text-xs font-bold text-apple-ink leading-tight">Arulmigu Manakula CMS</p>
            <p className="text-[10px] text-apple-muted capitalize">{profile?.role?.replace(/_/g, ' ') || 'Admin'} Portal</p>
          </div>
        </div>
      </div>
      <nav className="flex-1 space-y-0.5 px-2 py-3 overflow-y-auto">
        {visibleNav.map(({ label, icon: Icon, path }) => (
          <NavLink key={label} to={path} end={path === ''}
            className={({ isActive }) => `apple-sidebar-item ${isActive ? 'active' : ''}`}
          >
            <Icon size={17} /><span>{label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="p-3 border-t border-gray-100 space-y-1">
        <a href="/" className="w-full apple-sidebar-item hover:bg-gray-50 flex items-center gap-3 justify-start text-apple-ink">
          <Home size={17} /> Back to Home
        </a>
        <button onClick={onSignOut} className="w-full apple-sidebar-item text-red-500 hover:bg-red-50">
          <LogOut size={17} /> Sign Out
        </button>
      </div>
    </aside>
  )
}

const fadePage = { hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.22,1,0.36,1] } } }

function AdminOverview() {
  const navigate = useNavigate()
  const today = new Date().toISOString().split('T')[0]
  const [startDate, setStartDate] = useState(today)
  const [endDate, setEndDate] = useState(today)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  const fetchDashboard = async () => {
    try {
      setLoading(true)
      const { data: session } = await supabase.auth.getSession()
      const url = new URL(`${import.meta.env.VITE_API_URL}/api/admin/dashboard`)
      if (startDate && endDate) {
        url.searchParams.append('start_date', startDate)
        url.searchParams.append('end_date', endDate)
      }
      const res = await fetch(url.toString(), {
        headers: { 'Authorization': `Bearer ${session?.session?.access_token}` }
      })
      if (res.status === 401) {
        window.dispatchEvent(new CustomEvent('admin:session-expired'))
        return
      }
      if (!res.ok) throw new Error("Failed to fetch dashboard")
      const d = await res.json()
      setData(d)
    } catch(e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchDashboard()
  }, [startDate, endDate])

  const kpis = [
    { label: 'Revenue', value: `₹${data?.revenue || 0}`, icon: IndianRupee, color: 'text-temple-green', path: 'bookings' },
    { label: 'Total Bookings', value: data?.bookings || 0, icon: CalendarCheck, color: 'text-temple-saffron', path: 'bookings' },
    { label: 'Donations (₹)', value: `₹${data?.total_donations || 0}`, icon: HeartHandshake, color: 'text-temple-gold', path: 'donations' },
    { label: 'Total Donations', value: data?.donations_count || 0, icon: Users, color: 'text-apple-blue', path: 'donations' },
  ]
  return (
    <motion.div variants={fadePage} initial="hidden" animate="visible" className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-apple-ink">Dashboard</h1>
        <div className="flex items-center gap-2 text-sm bg-white p-1 rounded-lg border border-gray-100 shadow-sm">
          <input 
            type="date" 
            className="apple-input py-1.5 border-none bg-transparent"
            value={startDate}
            onChange={e => setStartDate(e.target.value)}
          />
          <span className="text-apple-muted">to</span>
          <input 
            type="date" 
            className="apple-input py-1.5 border-none bg-transparent"
            value={endDate}
            onChange={e => setEndDate(e.target.value)}
          />
          {(startDate || endDate) && (
            <button 
              onClick={() => { setStartDate(''); setEndDate(''); }} 
              className="px-3 py-1.5 text-xs text-apple-blue hover:bg-apple-blue/10 rounded-md font-medium transition-colors"
            >
              Total
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map(({ label, value, icon: Icon, color, path }) => (
          <div 
            key={label} 
            onClick={() => path && navigate(path)}
            className={`apple-stat-card ${path ? 'cursor-pointer hover:shadow-sm transition-shadow hover:-translate-y-0.5' : ''}`}
          >
            <div className="flex items-center justify-between mb-1">
              <p className="text-xs text-apple-muted">{label}</p>
              <Icon size={15} className={color} />
            </div>
            <p className={`text-2xl font-bold ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="apple-card overflow-hidden p-0">
          <div className="p-4 border-b border-gray-100">
            <h3 className="text-sm font-semibold text-apple-ink">Recent Bookings</h3>
          </div>
          <div className="divide-y divide-gray-100 max-h-80 overflow-y-auto">
            {loading ? (
              <div className="p-10 flex justify-center"><Loader2 className="animate-spin text-temple-saffron" /></div>
            ) : !data?.recent_bookings?.length ? (
              <div className="p-10 text-center text-apple-muted text-sm">No recent bookings</div>
            ) : (
              data.recent_bookings.map(b => (
                <div key={b.id} className="p-4 flex items-center justify-between hover:bg-gray-50">
                  <div>
                    <p className="text-sm font-medium text-apple-ink">{b.user_name}</p>
                    <p className="text-xs text-apple-muted">{b.service_name} • {new Date(b.date).toLocaleDateString()}</p>
                  </div>
                  <span className={`text-[10px] px-2 py-1 rounded-full font-bold uppercase ${b.status === 'confirmed' ? 'bg-temple-green/10 text-temple-green' : 'bg-apple-amber/10 text-apple-amber'}`}>
                    {b.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="apple-card overflow-hidden p-0">
          <div className="p-4 border-b border-gray-100">
            <h3 className="text-sm font-semibold text-apple-ink">Recent Donations</h3>
          </div>
          <div className="divide-y divide-gray-100 max-h-80 overflow-y-auto">
            {loading ? (
              <div className="p-10 flex justify-center"><Loader2 className="animate-spin text-temple-saffron" /></div>
            ) : !data?.recent_donations?.length ? (
              <div className="p-10 text-center text-apple-muted text-sm">No recent donations</div>
            ) : (
              data.recent_donations.map(d => (
                <div key={d.id} className="p-4 flex items-center justify-between hover:bg-gray-50">
                  <div>
                    <p className="text-sm font-medium text-apple-ink">{d.user_name}</p>
                    <p className="text-xs text-apple-muted">{new Date(d.created_at).toLocaleDateString()} • {d.reference}</p>
                  </div>
                  <span className="text-sm font-bold text-temple-green">
                    ₹{d.amount_rupees}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </motion.div>
  )
}



function Placeholder({ title, desc }) {
  return (
    <motion.div variants={fadePage} initial="hidden" animate="visible" className="space-y-4">
      <h2 className="text-xl font-semibold text-apple-ink">{title}</h2>
      <div className="apple-card">
        <div className="text-center py-16 text-apple-muted text-sm">
          {desc || 'Coming in Phase 5 — in development'}
        </div>
      </div>
    </motion.div>
  )
}

export default function AdminDashboard() {
  const { signOut, profile } = useAuthStore()
  const navigate = useNavigate()
  const [perms, setPerms] = useState(null)
  const [loading, setLoading] = useState(true)
  const [sessionExpired, setSessionExpired] = useState(false)

  useEffect(() => {
    let active = true

    async function verifyAndFetchPerms(showLoader = true) {
      if (showLoader && active) setLoading(true)
      try {
        let { data: { session } } = await supabase.auth.getSession()
        if (!session?.access_token || (session.expires_at && session.expires_at * 1000 < Date.now() + 10000)) {
          const { data: refreshed } = await supabase.auth.refreshSession()
          session = refreshed?.session ?? null
        }

        if (!session?.access_token) {
          if (active) {
            setSessionExpired(true)
            setPerms({})
          }
          return
        }

        let res = await fetch(`${import.meta.env.VITE_API_URL}/api/admin/my_permissions`, {
          headers: { Authorization: `Bearer ${session.access_token}` }
        })

        if (res.status === 401) {
          const { data: refreshed } = await supabase.auth.refreshSession()
          const nextToken = refreshed?.session?.access_token
          if (nextToken) {
            res = await fetch(`${import.meta.env.VITE_API_URL}/api/admin/my_permissions`, {
              headers: { Authorization: `Bearer ${nextToken}` }
            })
          }
        }

        if (res.status === 401) {
          if (active) {
            setSessionExpired(true)
            setPerms({})
          }
          return
        }

        if (res.ok) {
          const data = await res.json()
          if (active) {
            setSessionExpired(false)
            setPerms(data)
          }
        } else {
          if (active) setPerms({})
        }
      } catch (e) {
        if (active) setPerms({})
      } finally {
        if (active) setLoading(false)
      }
    }

    verifyAndFetchPerms(true)

    const onExpired = () => {
      if (active) setSessionExpired(true)
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        verifyAndFetchPerms(false)
      }
    }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' && active) {
        setSessionExpired(true)
      }
    })

    window.addEventListener('admin:session-expired', onExpired)
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      active = false
      subscription?.unsubscribe()
      window.removeEventListener('admin:session-expired', onExpired)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [])

  const handleRelogin = async () => {
    await signOut()
    navigate('/admin/login')
  }

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center bg-apple-bg"><Loader2 className="animate-spin text-temple-saffron" /></div>
  }

  if (sessionExpired) {
    return (
      <div className="min-h-screen bg-apple-bg font-display flex flex-col">
        <header className="h-14 bg-white border-b border-gray-200 flex items-center px-4 sm:px-6 gap-3 sticky top-0 z-20">
          <img src={logoGold} alt="Temple" className="w-7 h-7 object-contain" />
          <span className="font-bold text-sm text-apple-ink">Arulmigu Manakula Vinayagar — Admin CMS</span>
        </header>
        <main className="flex-1 flex items-center justify-center p-4">
          <div className="apple-card max-w-md w-full p-7 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-temple-saffron">
              <AlertCircle size={24} aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-xl font-bold text-apple-ink">Admin Session Expired</h1>
              <p className="text-sm text-apple-muted leading-relaxed">
                Your admin login session has expired for security. Please log in again to view bookings, services, and reports.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5 pt-2 justify-center">
              <button
                type="button"
                onClick={handleRelogin}
                className="apple-button py-2.5 px-6 text-sm font-semibold cursor-pointer"
              >
                Log In Again
              </button>
              <a
                href="/"
                className="apple-button-secondary py-2.5 px-5 text-sm font-semibold"
              >
                Back to Home
              </a>
            </div>
          </div>
        </main>
      </div>
    )
  }

  const hasPerm = (p) => perms?.all || perms?.[p]
  const hasAnySectionPerm = perms?.all || ADMIN_NAV.some((n) => n.perm !== 'any' && perms?.[n.perm])

  return (
    <div className="min-h-screen bg-apple-bg font-display">
      <header className="h-14 bg-white border-b border-gray-200 flex items-center px-4 sm:px-6 gap-3 sticky top-0 z-20">
        <img src={logoGold} alt="Temple" className="w-7 h-7 object-contain" />
        <span className="font-bold text-sm text-apple-ink">Arulmigu Manakula Vinayagar — Admin CMS</span>
        <div className="flex-1" />
        <span className={`apple-badge ${perms?.all ? 'apple-badge-purple' : 'apple-badge-blue'}`}>
          {profile?.role?.replace(/_/g, ' ') || 'Admin'}
        </span>
      </header>

      <div className="flex h-[calc(100vh-56px)]">
        <AdminSidebar profile={profile} perms={perms} onSignOut={async () => { await signOut(); navigate('/admin/login') }} />
        <main className="flex-1 overflow-y-auto p-6">
          {!hasAnySectionPerm && (
            <div className="mb-5 p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-amber-900">
                <AlertCircle size={18} className="text-temple-saffron shrink-0 mt-0.5" aria-hidden="true" />
                <div className="text-xs sm:text-sm">
                  <p className="font-bold">Admin Session or Permissions Unavailable</p>
                  <p className="text-amber-800 mt-0.5">
                    Your session may have expired or permissions could not be loaded. Please log in again to restore full CMS access.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleRelogin}
                className="apple-button py-2 px-4 text-xs font-semibold shrink-0 cursor-pointer"
              >
                Log In Again
              </button>
            </div>
          )}
          <Routes>
            <Route index element={<AdminOverview />} />
            {hasPerm('manage_bookings') && <Route path="bookings" element={<BookingsManager />} />}
            {hasPerm('manage_services') && <Route path="services" element={<ServicesManager />} />}
            {hasPerm('manage_users') && <Route path="users" element={<UserManager />} />}
            {hasPerm('manage_roles') && <Route path="roles" element={<RolesManager />} />}
            {hasPerm('manage_roles') && <Route path="audit-logs" element={<AuditLogsManager />} />}
            {hasPerm('manage_calendar') && <Route path="calendar" element={<CalendarManager />} />}
            {hasPerm('manage_notices') && <Route path="notices" element={<NoticesManager />} />}
            {hasPerm('view_reports') && <Route path="reports" element={<ReportsManager />} />}
            {hasPerm('view_reports') && <Route path="donations" element={<DonationsManager />} />}
            {hasPerm('manage_exemptions') && <Route path="tax-exemptions" element={<TaxExemptionsManager />} />}
            {hasPerm('manage_roles') && <Route path="settings" element={<SettingsManager />} />}
            <Route path="*" element={<div className="py-20 text-center text-apple-muted">Select an option from the sidebar.</div>} />
          </Routes>
        </main>
      </div>
    </div>
  )
}
