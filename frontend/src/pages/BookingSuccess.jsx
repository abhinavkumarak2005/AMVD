import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { CheckCircle2, Home, LayoutDashboard } from 'lucide-react'
import Header from '../components/layout/Header'
import Footer from '../components/layout/Footer'
import logoBlack from '../assets/logo-black.png'

export default function BookingSuccess() {
  const { state } = useLocation()
  const bookingId = state?.bookingId || 'SMV-XXXX-XXXX'

  return (
    <div className="min-h-dvh flex flex-col">
      <Header />
      <main id="main-content" tabIndex={-1} className="flex-1 flex items-center justify-center py-12 px-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
          className="surface-card w-full max-w-md rounded-[24px] overflow-hidden"
        >
          {/* Header */}
          <div className="bg-gradient-to-br from-temple-green to-[#3D491E] p-8 text-center text-white">
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.15, type: 'spring', stiffness: 200 }}
              className="w-16 h-16 mx-auto mb-4 bg-white/20 rounded-2xl flex items-center justify-center"
            >
              <CheckCircle2 size={36} className="text-white" aria-hidden="true" />
            </motion.div>
            <h1 className="font-serif text-2xl font-bold">Booking Confirmed!</h1>
            <p className="text-white/85 text-sm mt-1">Your seva has been successfully registered</p>
          </div>

          {/* Body */}
          <div className="p-6 space-y-5">
            <div className="surface-tile flex items-center gap-3 justify-center rounded-xl p-3">
              <img src={logoBlack} alt="Temple Logo" className="w-10 h-10 object-contain" />
              <div className="text-center">
                <p className="text-xs font-bold text-[var(--ink)]">Arulmigu Manakula Vinayagar Devasthanam</p>
                <p className="text-[10px] text-[var(--ink-muted)]">Official Booking Receipt</p>
              </div>
            </div>

            <div className="text-center">
              <p className="eyebrow text-[var(--ink-muted)]">Booking Reference</p>
              <p className="font-mono text-xl font-bold text-[var(--ink)] tracking-wider mt-1 tabular-nums">{bookingId}</p>
            </div>

            <div className="surface-tile rounded-xl p-4 text-center">
              <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                May Lord Arulmigu Manakula Vinayagar shower his blessings upon you and your family.
                A confirmation has been sent to your email.
              </p>
            </div>

            <div className="space-y-2.5">
              <Link
                to="/dashboard/receipts"
                className="pressable w-full flex items-center justify-center gap-2 py-3 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold text-sm shadow-sm"
              >
                <LayoutDashboard size={16} aria-hidden="true" />
                <span>View Receipts in Dashboard</span>
              </Link>
              <Link
                to="/"
                className="pressable w-full flex items-center justify-center gap-2 py-2.5 rounded-full bg-[var(--surface)] surface-hairline text-[var(--ink-secondary)] text-sm font-medium hover:text-[var(--ink)]"
              >
                <Home size={14} aria-hidden="true" />
                <span>Back to Homepage</span>
              </Link>
            </div>
          </div>
        </motion.div>
      </main>
      <Footer />
    </div>
  )
}
