import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { Phone, Mail, MapPin, HelpCircle, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import logoGold from '../../assets/logo-gold.png'
import { TEMPLE_INFO } from '../../lib/templeConfig'

const QUICK_LINKS = [
  { label: 'About Us', to: '/#history' },
  { label: 'Types of Ganesha', to: '/types-of-ganesha' },
  { label: 'Pooja Booking', to: '/services' },
  { label: 'Donations', to: '/donations' },
  { label: 'Photo Gallery', to: '/#gallery' },
  { label: 'Contact Us', to: '/#contact' },
]

const SERVICE_LINKS = [
  { label: 'Pooja Services', to: '/services?category=Pooja' },
  { label: 'Maha Abhisegam', to: '/services?category=Abhisegam' },
  { label: 'Ganapathy Homam', to: '/services?category=Homam' },
  { label: 'Annadhanam', to: '/services?category=Annadhanam' },
  { label: 'Thiru Kalyanam', to: '/services?category=Thirukalyanam' },
  { label: 'e-Hundi Kanikkai', to: '/donations' },
]

const INFO_LINKS = [
  { label: 'Temple Timings', to: '/#timings' },
  { label: 'Frequently Asked Questions', to: '/#faq' },
  { label: 'Privacy Policy', to: '/privacy-policy' },
  { label: 'Terms & Conditions', to: '/terms-and-conditions' },
  { label: 'Refund Policy', to: '/refund-policy' },
]

export default function Footer() {
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [feedback, setFeedback] = useState(null)

  const handleSubscribe = async (e) => {
    e.preventDefault()
    const trimmed = email.trim()
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/

    if (!trimmed) {
      const msg = 'Please enter your email address.'
      setFeedback({ type: 'error', text: msg })
      toast.error(msg)
      return
    }
    if (!emailRegex.test(trimmed)) {
      const msg = 'Please enter a valid email address.'
      setFeedback({ type: 'error', text: msg })
      toast.error(msg)
      return
    }

    setSubmitting(true)
    setFeedback(null)
    try {
      const baseUrl = import.meta.env.VITE_API_URL || ''
      const res = await fetch(`${baseUrl}/api/newsletter/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.detail || 'Unable to subscribe right now. Please try again later.')
      }
      const msg = data.message || 'Subscribed to darshan and festival updates.'
      setFeedback({ type: 'success', text: msg })
      toast.success(msg)
      if (data.status !== 'already_subscribed') {
        setEmail('')
      }
    } catch (err) {
      const msg = err.message || 'Unable to subscribe right now. Please try again later.'
      setFeedback({ type: 'error', text: msg })
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <footer
      className="bg-temple-dark-olive text-white/85 pt-16 pb-8 border-t-2 border-temple-gold/40 relative overflow-hidden scroll-mt-24"
      id="contact"
    >
      <div className="absolute -bottom-10 right-0 opacity-5 pointer-events-none" aria-hidden="true">
        <img src={logoGold} alt="" className="w-80 h-80 object-contain" />
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-8 relative">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-12 gap-8 pb-12 border-b border-[#4B5927]">
          {/* About & Direct Contact */}
          <div className="lg:col-span-4 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-lg bg-temple-cream/10 border border-temple-gold/40 flex items-center justify-center p-1 shrink-0">
                <img src={logoGold} alt="Temple Logo" className="w-full h-full object-contain" />
              </div>
              <span className="font-serif text-base font-bold text-white tracking-wide">
                {TEMPLE_INFO.name}
              </span>
            </div>
            <p className="text-xs text-white/75 leading-relaxed text-left">
              Arulmigu Manakula Vinayagar Temple is one of the most celebrated and historic Ganesha temples
              in South India, situated in the coastal town of Puducherry. Believed to have manifested
              over five centuries ago, it serves as a fountainhead of peace, unity, and divine grace.
            </p>

            {/* Temple Contact Details */}
            <div className="space-y-1.5 text-xs text-white/80 pt-1">
              <p className="flex items-start gap-2">
                <MapPin size={14} className="text-temple-gold shrink-0 mt-0.5" aria-hidden="true" />
                <span>{TEMPLE_INFO.address}</span>
              </p>
              <p className="flex items-center gap-2">
                <Phone size={14} className="text-temple-gold shrink-0" aria-hidden="true" />
                <a href={TEMPLE_INFO.phoneHref} className="hover:text-temple-gold transition-colors">
                  {TEMPLE_INFO.phoneDisplay}
                </a>
              </p>
              <p className="flex items-center gap-2">
                <Mail size={14} className="text-temple-gold shrink-0" aria-hidden="true" />
                <a href={TEMPLE_INFO.emailHref} className="hover:text-temple-gold transition-colors break-all">
                  {TEMPLE_INFO.email}
                </a>
              </p>
            </div>

            <div className="pt-2">
              <span className="text-xs font-semibold uppercase text-temple-gold tracking-wider block">
                Connect With Temple Office
              </span>
              <div className="flex items-center gap-2.5 mt-2">
                <a
                  href={TEMPLE_INFO.phoneHref}
                  aria-label="Call Temple Office"
                  className="w-9 h-9 rounded-full bg-[#394220] hover:bg-temple-saffron flex items-center justify-center text-temple-gold hover:text-white transition"
                >
                  <Phone size={15} aria-hidden="true" />
                </a>
                <a
                  href={TEMPLE_INFO.emailHref}
                  aria-label="Email Temple Office"
                  className="w-9 h-9 rounded-full bg-[#394220] hover:bg-temple-saffron flex items-center justify-center text-temple-gold hover:text-white transition"
                >
                  <Mail size={15} aria-hidden="true" />
                </a>
                <a
                  href={TEMPLE_INFO.mapsHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Temple Location on Google Maps"
                  className="w-9 h-9 rounded-full bg-[#394220] hover:bg-temple-saffron flex items-center justify-center text-temple-gold hover:text-white transition"
                >
                  <MapPin size={15} aria-hidden="true" />
                </a>
                <Link
                  to="/faqs"
                  aria-label="Devotee FAQs and Help"
                  className="w-9 h-9 rounded-full bg-[#394220] hover:bg-temple-saffron flex items-center justify-center text-temple-gold hover:text-white transition"
                >
                  <HelpCircle size={15} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>

          {/* Quick Links */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="font-serif text-sm font-bold text-temple-gold tracking-wider uppercase">Quick Links</h3>
            <ul className="space-y-2 text-xs">
              {QUICK_LINKS.map((item) => (
                <li key={item.label}>
                  <Link to={item.to} className="hover:text-temple-saffron transition-colors">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Services */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="font-serif text-sm font-bold text-temple-gold tracking-wider uppercase">Services</h3>
            <ul className="space-y-2 text-xs">
              {SERVICE_LINKS.map((item) => (
                <li key={item.label}>
                  <Link to={item.to} className="hover:text-temple-saffron transition-colors">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Information */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="font-serif text-sm font-bold text-temple-gold tracking-wider uppercase">Information</h3>
            <ul className="space-y-2 text-xs">
              {INFO_LINKS.map((item) => (
                <li key={item.label}>
                  <Link to={item.to} className="hover:text-temple-saffron transition-colors">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Newsletter */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="font-serif text-sm font-bold text-temple-gold tracking-wider uppercase">Newsletter</h3>
            <p className="text-xs text-white/75 leading-relaxed">
              Subscribe to receive divine darshan updates, festival dates, and temple announcements.
            </p>
            <form className="space-y-2" onSubmit={handleSubscribe} noValidate>
              <label htmlFor="footer-newsletter-email" className="sr-only">
                Email address for temple newsletter
              </label>
              <input
                id="footer-newsletter-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  if (feedback) setFeedback(null)
                }}
                aria-invalid={feedback?.type === 'error' ? 'true' : undefined}
                aria-describedby={feedback ? 'footer-newsletter-feedback' : undefined}
                placeholder="Enter your email"
                className="w-full px-3 py-2 text-xs rounded bg-white text-temple-brown placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-temple-saffron"
              />
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2 rounded bg-temple-saffron hover:bg-temple-saffron-hover text-white text-xs font-bold tracking-wide transition shadow-sm disabled:opacity-60 flex items-center justify-center gap-1.5"
              >
                {submitting && <Loader2 size={13} className="animate-spin" aria-hidden="true" />}
                <span>{submitting ? 'Subscribing...' : 'Subscribe'}</span>
              </button>
              {feedback && (
                <div
                  id="footer-newsletter-feedback"
                  role={feedback.type === 'error' ? 'alert' : 'status'}
                  className={`flex items-start gap-1.5 text-[11px] leading-snug pt-0.5 ${
                    feedback.type === 'success' ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  {feedback.type === 'success' ? (
                    <CheckCircle2 size={13} className="shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <AlertCircle size={13} className="shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <span>{feedback.text}</span>
                </div>
              )}
            </form>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-white/70">
          <p>© 2026 {TEMPLE_INFO.name}. All Rights Reserved. Reg: {TEMPLE_INFO.registration}</p>
          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
            <Link to="/privacy-policy" className="hover:text-temple-gold transition-colors">Privacy Policy</Link>
            <span aria-hidden="true">•</span>
            <Link to="/terms-and-conditions" className="hover:text-temple-gold transition-colors">Terms & Conditions</Link>
            <span aria-hidden="true">•</span>
            <Link to="/refund-policy" className="hover:text-temple-gold transition-colors">Refund Policy</Link>
            <span aria-hidden="true">•</span>
            <Link to="/faqs" className="hover:text-temple-gold transition-colors">FAQs</Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
