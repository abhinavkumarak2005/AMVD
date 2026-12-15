import React from 'react'
import { Link } from 'react-router-dom'
import { Landmark, Home, CalendarDays, HeartHandshake } from 'lucide-react'
import Header from '../components/layout/Header'
import Footer from '../components/layout/Footer'

export default function NotFound() {
  return (
    <div className="min-h-dvh flex flex-col">
      <Header />
      <main id="main-content" tabIndex={-1} className="flex-1 flex items-center justify-center py-16 px-4">
        <div className="surface-card max-w-md w-full rounded-[24px] p-8 text-center space-y-5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--surface-subtle)] surface-hairline flex items-center justify-center text-[var(--accent)]">
            <Landmark size={28} aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <p className="eyebrow text-[var(--ink-muted)]">404 — Page Not Found</p>
            <h1 className="display-title font-serif text-3xl font-bold text-[var(--ink)]">
              Sanctum Path Not Found
            </h1>
            <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
              The page you are looking for does not exist or may have moved. Please return to our homepage or browse available sevas.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <Link
              to="/"
              className="pressable flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold shadow-sm"
            >
              <Home size={15} aria-hidden="true" />
              <span>Homepage</span>
            </Link>
            <Link
              to="/services"
              className="pressable flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-[var(--surface)] surface-hairline hover:bg-[var(--surface-subtle)] text-[var(--ink)] text-xs font-semibold"
            >
              <CalendarDays size={15} aria-hidden="true" />
              <span>View Sevas</span>
            </Link>
          </div>
          <Link
            to="/donations"
            className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--temple-green)] hover:underline pt-1"
          >
            <HeartHandshake size={14} aria-hidden="true" />
            <span>Make an e-Hundi Offering</span>
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  )
}
