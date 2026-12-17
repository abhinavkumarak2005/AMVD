import React, { useState, useEffect, useRef } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { User, LogOut, LayoutDashboard, ChevronDown, Menu, X, HeartHandshake } from 'lucide-react'
import { useAuthStore, useBookingStore } from '../../store'
import logoGold from '../../assets/logo-gold.png'

const NAV_LINKS = [
  { label: 'Home', href: '/' },
  { label: 'Services', href: '/services' },
  { label: 'Types of Ganesha', href: '/types-of-ganesha' },
  { label: 'Timings', href: '/#timings' },
  { label: 'Gallery', href: '/#gallery' },
  { label: 'FAQ', href: '/#faq' },
  { label: 'Donations', href: '/donations' },
  { label: 'IT Team', href: '/it-team' },
  { label: 'Contact Us', href: '/#contact' },
]

export default function Header() {
  const [scrolled, setScrolled] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const { session, profile, openAuthModal, signOut } = useAuthStore()
  const navigate = useNavigate()
  const location = useLocation()
  const profileRef = useRef(null)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    setMobileOpen(false)
    setProfileOpen(false)
  }, [location.pathname, location.hash])

  useEffect(() => {
    if (!profileOpen) return
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setProfileOpen(false)
    }
    const onPointerDown = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [profileOpen])

  const isCurrentLink = (href) => {
    if (href === '/') return location.pathname === '/' && !location.hash
    if (href.startsWith('/#')) return location.pathname === '/' && location.hash === href.slice(1)
    return location.pathname === href
  }

  return (
    <header className="sticky top-3 z-40 px-2.5 sm:px-6 pointer-events-none">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-xl focus:bg-[var(--ink)] focus:text-white focus:text-xs focus:font-semibold focus:shadow-lg pointer-events-auto"
      >
        Skip to main content
      </a>

      <div
        className={`floating-nav pointer-events-auto mx-auto max-w-7xl rounded-[22px] px-3 py-2 sm:px-5 sm:py-2.5 transition-colors duration-200 ${
          scrolled ? '!bg-white/[0.92]' : ''
        }`}
      >
        <div className="flex items-center justify-between gap-2 sm:gap-4">
          {/* Brand */}
          <Link
            to="/"
            className="pressable flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1 xl:flex-initial rounded-xl group"
          >
            <div className="w-8 h-8 sm:w-11 sm:h-11 shrink-0 rounded-xl bg-[var(--surface-subtle)] surface-hairline flex items-center justify-center p-1 group-hover:scale-105 transition-transform">
              <img
                src={logoGold}
                alt="Arulmigu Manakula Vinayagar"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-serif text-[13px] sm:text-base font-bold tracking-tight text-[var(--ink)] leading-tight truncate group-hover:text-[var(--accent)] transition-colors">
                Arulmigu Manakula
              </span>
              <span className="text-[8.5px] sm:text-[11px] font-semibold tracking-wide sm:tracking-wider uppercase text-temple-gold leading-tight truncate">
                Vinayagar Devasthanam
              </span>
            </div>
          </Link>

          {/* Desktop Nav */}
          <nav aria-label="Primary" className="hidden xl:flex items-center gap-0.5 text-[13px]">
            {NAV_LINKS.map((link) => {
              const active = isCurrentLink(link.href)
              return (
                <Link
                  key={link.label}
                  to={link.href}
                  aria-current={active ? 'page' : undefined}
                  className={`pressable rounded-full px-2.5 py-1.5 whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[var(--surface-muted)] font-semibold text-[var(--ink)]'
                      : 'font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]'
                  }`}
                >
                  {link.label}
                </Link>
              )
            })}
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {session ? (
              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => setProfileOpen((o) => !o)}
                  aria-label="Account menu"
                  aria-expanded={profileOpen}
                  aria-haspopup="menu"
                  className="pressable flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-full bg-[var(--surface)] surface-hairline text-xs font-semibold text-[var(--ink)] cursor-pointer"
                >
                  <div className="w-6 h-6 rounded-full bg-[var(--accent)] flex items-center justify-center text-white overflow-hidden">
                    <User size={14} aria-hidden="true" />
                  </div>
                  <span className="hidden sm:block max-w-[100px] truncate">
                    {(profile?.full_name || session.user.user_metadata?.full_name || 'Account').split(' ')[0]}
                  </span>
                  <ChevronDown
                    size={13}
                    className={`transition-transform text-[var(--ink-muted)] ${profileOpen ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>

                <AnimatePresence>
                  {profileOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 8, scale: 0.96 }}
                      transition={{ duration: 0.15 }}
                      className="absolute right-0 mt-2 w-52 bg-[var(--surface)] rounded-2xl overflow-hidden z-50"
                      style={{ boxShadow: 'var(--shadow-popover)' }}
                    >
                      <div className="p-3 border-b border-[var(--border-subtle)]">
                        <p className="text-sm font-semibold text-[var(--ink)] truncate">
                          {profile?.full_name || 'Devotee'}
                        </p>
                        <p className="text-xs text-[var(--ink-muted)] truncate">
                          {profile?.email || session.user.email}
                        </p>
                      </div>
                      <div className="py-1">
                        <button
                          type="button"
                          onClick={() => { navigate('/dashboard'); setProfileOpen(false) }}
                          className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-[var(--ink)] hover:bg-[var(--surface-subtle)] transition-colors"
                        >
                          <LayoutDashboard size={15} className="text-[var(--ink-muted)]" aria-hidden="true" />
                          <span>My Dashboard</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setProfileOpen(false)
                            const blocked = useBookingStore.getState().requestLeaveSession(() => {
                              signOut()
                            })
                            if (!blocked) signOut()
                          }}
                          className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors"
                        >
                          <LogOut size={15} aria-hidden="true" />
                          <span>Sign Out</span>
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="pressable hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--surface)] surface-hairline text-xs font-semibold text-[var(--ink)] whitespace-nowrap cursor-pointer"
              >
                <User size={14} aria-hidden="true" />
                <span>Log In</span>
              </button>
            )}

            <Link
              to="/donations"
              className="pressable inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold tracking-wide shadow-sm whitespace-nowrap"
            >
              <span>Donate</span>
              <HeartHandshake size={14} aria-hidden="true" />
            </Link>

            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileOpen}
              aria-controls="mobile-primary-nav"
              className="pressable xl:hidden w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[var(--surface)] surface-hairline text-[var(--ink)] flex items-center justify-center cursor-pointer"
            >
              {mobileOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer inside Floating Pill */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.nav
              id="mobile-primary-nav"
              aria-label="Mobile navigation"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="xl:hidden overflow-hidden border-t border-[var(--border-subtle)] mt-2.5 pt-2"
            >
              <div className="grid grid-cols-2 gap-1 pb-1.5">
                {NAV_LINKS.map((link) => {
                  const active = isCurrentLink(link.href)
                  return (
                    <Link
                      key={link.label}
                      to={link.href}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => setMobileOpen(false)}
                      className={`px-3 py-2 rounded-xl text-xs transition-colors ${
                        active
                          ? 'bg-[var(--surface-muted)] text-[var(--ink)] font-semibold'
                          : 'font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {link.label}
                    </Link>
                  )
                })}
                {!session && (
                  <button
                    type="button"
                    onClick={() => { openAuthModal('login'); setMobileOpen(false) }}
                    className="col-span-2 text-center px-3 py-2 mt-1 rounded-xl bg-[var(--surface-subtle)] surface-hairline text-xs font-semibold text-[var(--accent)]"
                  >
                    Log In / Sign Up
                  </button>
                )}
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </div>
    </header>
  )
}
