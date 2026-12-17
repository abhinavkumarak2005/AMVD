import React, { useEffect } from 'react'
import {
  createBrowserRouter,
  createRoutesFromElements,
  RouterProvider,
  Route,
  Navigate,
  Outlet,
  useLocation,
} from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { Toaster } from 'sonner'
import { useAuthStore } from './store'

import Landing from './pages/Landing'
import Services from './pages/Services'
import BookingFlow from './pages/BookingFlow'
import BookingSuccess from './pages/BookingSuccess'
import Dashboard from './pages/Dashboard'
import AdminDashboard from './pages/AdminDashboard'
import AdminLogin from './pages/AdminLogin'
import AuthModal from './components/layout/AuthModal'
import NoticeBanner from './components/layout/NoticeBanner'
import Donations from './pages/Donations'
import TypesOfGanesha from './pages/TypesOfGanesha'
import ItTeam from './pages/ItTeam'
import NotFound from './pages/NotFound'
import { PrivacyPolicy, TermsAndConditions, RefundPolicy, FaqsPage } from './pages/PolicyPages'

const ROUTE_TITLES = {
  '/': 'Arulmigu Manakula Vinayagar Devasthanam',
  '/services': 'Pooja & Seva Services | Arulmigu Manakula Vinayagar Devasthanam',
  '/types-of-ganesha': 'Types of Ganesha | Arulmigu Manakula Vinayagar Devasthanam',
  '/donations': 'e-Hundi Donations | Arulmigu Manakula Vinayagar Devasthanam',
  '/it-team': 'IT Team | Arulmigu Manakula Vinayagar Devasthanam',
  '/faqs': 'Frequently Asked Questions | Arulmigu Manakula Vinayagar Devasthanam',
  '/privacy-policy': 'Privacy Policy | Arulmigu Manakula Vinayagar Devasthanam',
  '/terms-and-conditions': 'Terms & Conditions | Arulmigu Manakula Vinayagar Devasthanam',
  '/refund-policy': 'Refund & Cancellation Policy | Arulmigu Manakula Vinayagar Devasthanam',
  '/booking/success': 'Booking Confirmed | Arulmigu Manakula Vinayagar Devasthanam',
  '/admin/login': 'Admin Portal | Arulmigu Manakula Vinayagar Devasthanam',
}

function ScrollAndTitleManager() {
  const location = useLocation()

  useEffect(() => {
    if (location.pathname.startsWith('/book/')) {
      document.title = 'Book Sacred Seva | Arulmigu Manakula Vinayagar Devasthanam'
    } else if (location.pathname.startsWith('/dashboard')) {
      document.title = 'Devotee Dashboard | Arulmigu Manakula Vinayagar Devasthanam'
    } else if (location.pathname.startsWith('/admin')) {
      document.title = 'Admin Dashboard | Arulmigu Manakula Vinayagar Devasthanam'
    } else {
      document.title = ROUTE_TITLES[location.pathname] || 'Page Not Found | Arulmigu Manakula Vinayagar Devasthanam'
    }
  }, [location.pathname])

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (location.hash) {
      const targetId = location.hash.slice(1)
      let attempts = 0
      const scrollToTarget = () => {
        const el = document.getElementById(targetId)
        if (el) {
          el.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'start' })
        } else if (attempts < 5) {
          attempts += 1
          requestAnimationFrame(scrollToTarget)
        }
      }
      requestAnimationFrame(scrollToTarget)
      return
    }

    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
  }, [location.pathname, location.hash])

  return null
}

function ActivityTracker() {
  const location = useLocation()
  const { session, profile } = useAuthStore()

  useEffect(() => {
    // Only track public/devotee routes or logins
    if (location.pathname.startsWith('/admin')) return

    try {
      fetch(`${import.meta.env.VITE_API_URL}/api/admin/audit-logs/activity`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action_type: 'PAGE_VISIT',
          page_url: location.pathname,
          user_id: session?.user?.id || null,
          user_name: profile?.full_name || session?.user?.email || 'Visitor',
          user_role: profile?.role || 'devotee',
        }),
      }).catch(() => {})
    } catch (e) {}
  }, [location.pathname, session?.user?.id])

  return null
}

function PrivateRoute({ children }) {
  const { session, isLoading } = useAuthStore()
  if (isLoading) return null
  return session ? children : <Navigate to="/" replace />
}

function AdminRoute({ children }) {
  const { profile, session, isLoading } = useAuthStore()
  if (isLoading) return null
  if (!session) return <Navigate to="/admin/login" replace />
  const role = profile?.role
  if (!role || !['admin', 'super_admin'].includes(role)) return <Navigate to="/" replace />
  return children
}

function RootLayout() {
  return (
    <>
      <ScrollAndTitleManager />
      <ActivityTracker />
      <NoticeBanner />
      <AuthModal />
      <Toaster position="top-right" richColors expand />
      <Outlet />
    </>
  )
}

const router = createBrowserRouter(
  createRoutesFromElements(
    <Route element={<RootLayout />}>
      <Route path="/" element={<Landing />} />
      <Route path="/services" element={<Services />} />
      <Route path="/types-of-ganesha" element={<TypesOfGanesha />} />
      <Route path="/it-team" element={<ItTeam />} />
      <Route path="/book/:serviceId" element={<BookingFlow />} />
      <Route path="/booking/success" element={<BookingSuccess />} />
      <Route path="/donations" element={<Donations />} />
      <Route path="/faqs" element={<FaqsPage />} />
      <Route path="/privacy-policy" element={<PrivacyPolicy />} />
      <Route path="/terms-and-conditions" element={<TermsAndConditions />} />
      <Route path="/refund-policy" element={<RefundPolicy />} />
      <Route path="/dashboard/*" element={<PrivateRoute><Dashboard /></PrivateRoute>} />
      <Route path="/admin/login" element={<AdminLogin />} />
      <Route path="/admin/*" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
      <Route path="*" element={<NotFound />} />
    </Route>
  )
)

export default function App() {
  const init = useAuthStore((s) => s.init)
  useEffect(() => { init() }, [init])

  return (
    <MotionConfig reducedMotion="user">
      <RouterProvider router={router} />
    </MotionConfig>
  )
}
