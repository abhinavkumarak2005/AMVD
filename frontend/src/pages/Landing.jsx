import React, { useState, useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Phone, Mail, MapPin, Lock, Sunrise, Sun, Sunset,
  ShieldCheck, Receipt, Landmark, Globe, ChevronLeft, ChevronRight, ArrowRight
} from 'lucide-react'
import { useAuthStore, useNoticeStore } from '../store'
import Header from '../components/layout/Header'
import Footer from '../components/layout/Footer'
import ServiceCard from '../components/booking/ServiceCard'
import FaqSection from '../components/layout/FaqSection'
import AnonymousDonationDialog from '../components/layout/AnonymousDonationDialog'
import { TEMPLE_INFO } from '../lib/templeConfig'
import { formatCategory } from '../lib/formatters'

// Real temple assets
import imgHero from '../assets/img/September_2023.jpg'
import imgServices1 from '../assets/img/IMG_7700.jpg'
import imgServices2 from '../assets/img/IMG_7904.jpg'
import imgEhundi from '../assets/img/IMG_7714.jpg'
import imgGallery1 from '../assets/img/IMG_7850.jpg'
import imgGallery2 from '../assets/img/IMG_7865.jpg'
import imgGallery3 from '../assets/img/IMG_7669.jpg'
import imgGallery4 from '../assets/img/IMG_7788.jpg'
import imgGallery5 from '../assets/img/IMG_7798.jpg'
import imgGallery6 from '../assets/img/IMG_7664.jpg'

// ── E-Hundi Donation Card ─────────────────────────────────────────────────
const AMOUNTS = [100, 500, 1000, 2500, 5000]

function EHundiCard() {
  const [selected, setSelected] = useState(1000)
  const [custom, setCustom] = useState('')
  const [showAuthOptions, setShowAuthOptions] = useState(false)
  const [showAnonDialog, setShowAnonDialog] = useState(false)
  const { session, openAuthModal } = useAuthStore()
  const navigate = useNavigate()

  const amount = custom ? parseInt(custom, 10) : selected

  const handleDonate = (forceAnonymous = false) => {
    if (!session && !forceAnonymous && !showAuthOptions) {
      setShowAuthOptions(true)
      return
    }
    if (!session && forceAnonymous) {
      setShowAnonDialog(true)
      return
    }
    navigate('/donations', { state: { amount, anonymous: forceAnonymous } })
  }

  return (
    <div className="rounded-[22px] bg-[var(--surface)] p-6 surface-hairline space-y-5">
      <div className="text-center space-y-1">
        <h3 className="section-title font-serif text-2xl font-bold text-[var(--ink)]">Make Your Offering</h3>
        <p className="text-xs text-[var(--ink-muted)]">Choose an amount or enter your own contribution</p>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {AMOUNTS.map((a) => {
          const isSelected = selected === a && !custom
          return (
            <button
              key={a}
              type="button"
              onClick={() => { setSelected(a); setCustom('') }}
              className={`pressable py-2.5 rounded-xl text-xs sm:text-sm font-semibold tabular-nums cursor-pointer ${
                isSelected
                  ? 'bg-[var(--temple-green)] text-white shadow-sm'
                  : 'bg-[var(--surface-subtle)] text-[var(--ink)] surface-hairline hover:bg-[var(--surface-muted)]'
              }`}
            >
              ₹{a.toLocaleString('en-IN')}
            </button>
          )
        })}
        <button
          type="button"
          onClick={() => { setSelected(0); setCustom('') }}
          className={`pressable py-2.5 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer ${
            !AMOUNTS.includes(selected) && !custom
              ? 'bg-[var(--ink)] text-white shadow-sm'
              : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)] surface-hairline hover:bg-[var(--surface-muted)]'
          }`}
        >
          Custom
        </button>
      </div>

      <div className="relative">
        <label htmlFor="landing-ehundi-custom" className="sr-only">
          Custom offering amount in rupees
        </label>
        <span className="absolute inset-y-0 left-3.5 flex items-center text-[var(--ink-muted)] text-sm font-semibold" aria-hidden="true">₹</span>
        <input
          id="landing-ehundi-custom"
          name="customAmount"
          type="number"
          min={10}
          inputMode="numeric"
          placeholder="Enter custom amount"
          value={custom}
          onChange={(e) => { setCustom(e.target.value); setSelected(0) }}
          className="field-control w-full pl-8 pr-3 rounded-xl text-sm tabular-nums"
        />
      </div>

      {(!session && showAuthOptions) ? (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => handleDonate(true)}
            className="pressable w-full py-3 px-5 rounded-full bg-[var(--temple-green)] hover:bg-[#3D491E] text-white font-semibold text-sm flex items-center justify-center shadow-sm cursor-pointer tabular-nums"
          >
            Donate Anonymously {amount ? `₹${amount.toLocaleString('en-IN')}` : ''}
          </button>
          <button
            type="button"
            onClick={() => openAuthModal('login')}
            className="pressable w-full py-2.5 px-5 rounded-full bg-[var(--surface-subtle)] surface-hairline text-[var(--ink)] hover:bg-[var(--surface-muted)] font-semibold text-xs cursor-pointer"
          >
            Login to track your offering
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => handleDonate(false)}
          className="pressable w-full py-3.5 px-6 rounded-full bg-[var(--temple-green)] hover:bg-[#3D491E] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer tabular-nums"
        >
          <span>Donate {amount ? `₹${amount.toLocaleString('en-IN')}` : ''}</span>
          <Lock size={15} className="opacity-90" aria-hidden="true" />
        </button>
      )}

      <div className="rounded-xl bg-[var(--surface-subtle)] p-3 surface-hairline text-center space-y-1.5">
        <p className="text-[11px] font-semibold text-[var(--ink)]">
          Official Reg: {TEMPLE_INFO.registration} • 80G &amp; Instant Receipt
        </p>
        <p className="text-[11px] text-[var(--ink-muted)]">
          Secured by Razorpay · UPI · Cards · Net Banking
        </p>
      </div>

      <AnonymousDonationDialog
        isOpen={showAnonDialog}
        amount={amount}
        onClose={() => setShowAnonDialog(false)}
        onContinueAnonymous={() =>
          navigate('/donations', {
            state: { amount, anonymous: true, confirmedAnonymousAmount: amount },
          })
        }
      />
    </div>
  )
}

// ── Gallery ───────────────────────────────────────────────────────────────
const GALLERY_ITEMS = [
  { src: imgGallery1, alt: 'Arulmigu Manakula Vinayagar Temple entrance Rajagopuram and archway' },
  { src: imgGallery2, alt: 'Illuminated golden mandapam and inner sanctum hall' },
  { src: imgGallery3, alt: 'Sculpted temple pillars and colorful ceiling artwork inside the mandapam' },
  { src: imgGallery4, alt: 'Sacred carved wall panels depicting different forms of Lord Ganesha' },
  { src: imgGallery5, alt: 'Golden-plated inner corridor and pillared hall of the temple' },
  { src: imgGallery6, alt: 'Sanctum altar decorated with garlands and lamps for darshan' },
]

// ── Temple Timings ────────────────────────────────────────────────────────
const TIMINGS = [
  { session: 'Morning Darshan', time: '5:45 AM – 12:00 PM', note: 'Thiruvanandal Pooja, Kalasandhi Pooja, Ucchikala Pooja' },
  { session: 'Afternoon Break', time: '12:00 PM – 4:00 PM', note: 'Temple closed for afternoon rest' },
  { session: 'Evening Darshan', time: '4:00 PM – 9:00 PM', note: 'Sayarakshai Pooja, Ardhajama Pooja' },
]

// ── Main Page ─────────────────────────────────────────────────────────────
export default function Landing() {
  const { fetchNotices } = useNoticeStore()
  const [services, setServices] = useState([])
  const scrollContainerRef = useRef(null)

  const scrollServices = (direction) => {
    const container = scrollContainerRef.current
    if (!container) return
    const firstCard = container.querySelector('article')
    const scrollAmount = firstCard ? firstCard.getBoundingClientRect().width + 20 : 320
    container.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth',
    })
  }

  useEffect(() => {
    fetchNotices()

    async function fetchServices() {
      try {
        const res = await fetch(`${import.meta.env.VITE_API_URL}/api/bookings/services`)
        if (res.ok) {
          const data = await res.json()
          setServices(
            data.map((s) => ({
              id: s.id,
              name: s.name,
              category: formatCategory(s.category, 'Pooja'),
              sessions: s.sessions,
              session_type: s.session_type,
              maxPersons: s.max_persons || 1,
              advanceDays: s.advance_days || 1,
              price: s.price_rupees || 0,
              featured:
                s.name.toLowerCase().includes('annadhanam') ||
                s.name.toLowerCase().includes('gold'),
            }))
          )
        }
      } catch (e) {
        console.error('Failed to fetch services')
      }
    }
    fetchServices()
  }, [fetchNotices])

  return (
    <>
      {/* ── Utility Top Bar ──────────────────────────────────────────── */}
      <aside className="bg-temple-olive text-white/90 text-xs py-2 px-4 sm:px-8 border-b border-[#4F5B2F] mb-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-2">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-4 sm:gap-6 font-medium tracking-wide">
            <a href={TEMPLE_INFO.phoneHref} className="flex items-center gap-1.5 hover:text-temple-gold transition-colors">
              <Phone size={12} className="text-temple-gold" aria-hidden="true" />
              <span>{TEMPLE_INFO.phoneDisplay}</span>
            </a>
            <a href={TEMPLE_INFO.emailHref} className="flex items-center gap-1.5 hover:text-temple-gold transition-colors">
              <Mail size={12} className="text-temple-gold" aria-hidden="true" />
              <span>{TEMPLE_INFO.email}</span>
            </a>
            <span className="hidden lg:flex items-center gap-1.5 text-white/85">
              <MapPin size={12} className="text-temple-gold" aria-hidden="true" />
              <span>{TEMPLE_INFO.shortAddress}</span>
            </span>
          </div>
          <div className="flex items-center gap-3 text-white/85 text-xs">
            <a href="#timings" className="hover:text-temple-gold transition">Timings</a>
            <span className="text-white/30" aria-hidden="true">|</span>
            <a href="#services" className="hover:text-temple-gold transition">Services</a>
            <span className="text-white/30" aria-hidden="true">|</span>
            <a href="#gallery" className="hover:text-temple-gold transition">Gallery</a>
            <span className="text-white/30" aria-hidden="true">|</span>
            <a href="#faq" className="hover:text-temple-gold transition">FAQ</a>
            <span className="text-white/30" aria-hidden="true">|</span>
            <a href="#contact" className="hover:text-temple-gold transition">Contact Us</a>
          </div>
        </div>
      </aside>

      <Header />

      <main id="main-content" tabIndex={-1}>
        {/* ── Hero Section ──────────────────────────────────────────────── */}
        <section
          className="relative overflow-hidden py-10 sm:py-14 lg:py-18 scroll-mt-24"
          id="history"
        >
          {/* Subtle temple gold mandala radiance */}
          <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[760px] h-[760px] rounded-full bg-mandala-glow opacity-75" />
          </div>

          <div className="max-w-7xl mx-auto px-4 sm:px-8 relative">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              {/* Left: Narrative */}
              <div className="lg:col-span-6 xl:col-span-7 space-y-5 sm:space-y-6">
                <div className="flex items-center gap-2 sm:gap-3 text-temple-saffron font-script text-2xl sm:text-4xl whitespace-nowrap">
                  <span className="text-temple-gold text-sm sm:text-lg shrink-0 whitespace-nowrap" aria-hidden="true">༻❁༺</span>
                  <span>History of the Temple</span>
                  <span className="text-temple-gold text-sm sm:text-lg shrink-0 whitespace-nowrap" aria-hidden="true">༻❁༺</span>
                </div>

                <h1 className="display-title font-serif text-3xl sm:text-4xl lg:text-5xl font-bold text-[var(--ink)]">
                  Arulmigu Manakula<br className="hidden sm:inline" /> Vinayagar Devasthanam
                </h1>

                <div className="space-y-3 text-left">
                  <p className="text-[var(--ink-secondary)] text-base sm:text-lg leading-relaxed">
                    The temple is deeply steeped in over 500 years of glorious lore and divine intervention.
                    Located in the French Quarter of Puducherry facing the Bay of Bengal, the presiding deity,
                    Lord Bhuvaneswara Ganesha, has showered limitless benevolence upon countless seekers.
                    Even during historical trials when efforts were made to relocate the sacred stone, the idol
                    miraculously reappeared at this holy pond site, affirming the immortal presence of the Lord.
                  </p>
                  <p className="text-[var(--ink-secondary)] text-sm sm:text-base leading-relaxed">
                    Devotees from every corner of the world gather here to offer prayers before commencing any
                    new endeavor, seeking blessings for prosperity, clarity of soul, and total liberation.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    to="/services"
                    className="pressable inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold text-sm shadow-sm"
                  >
                    <span>Explore Services</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                  <Link
                    to="/donations"
                    className="pressable inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[var(--surface)] surface-hairline text-[var(--ink)] font-semibold text-sm hover:bg-[var(--surface-subtle)]"
                  >
                    <span>Make e-Hundi Offering</span>
                  </Link>
                </div>
              </div>

              {/* Right: Framed Authentic Deity Photograph */}
              <div className="lg:col-span-6 xl:col-span-5 flex justify-center relative">
                <div className="relative max-w-md w-full">
                  <motion.div
                    animate={{ y: [0, -6, 0] }}
                    transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
                    className="surface-card rounded-[26px] p-2.5 sm:p-3"
                  >
                    <div className="relative rounded-[18px] overflow-hidden bg-[#241A13] surface-hairline aspect-[6/5]">
                      <img
                        src={imgHero}
                        alt="Arulmigu Manakula Vinayagar — Moolavar Sanctum Deity"
                        width={1600}
                        height={1333}
                        className="w-full h-full object-cover object-top"
                        loading="eager"
                        fetchPriority="high"
                      />
                    </div>
                  </motion.div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── e-Hundi Spotlight ─────────────────────────────────────────── */}
        <section className="py-10 lg:py-14 px-4 sm:px-8 scroll-mt-24 relative" id="ehundi">
          <div className="max-w-7xl mx-auto">
            <div className="relative overflow-hidden surface-card rounded-[26px] p-6 sm:p-10 lg:p-12 bg-gradient-to-br from-[#FFFDF9]/90 via-[#FAF0DF]/85 to-[#F4E3C8]/85">
              <div className="absolute -top-16 -left-16 w-56 h-56 rounded-full bg-temple-gold/15 blur-2xl pointer-events-none" aria-hidden="true" />
              <div className="absolute -bottom-16 -right-16 w-72 h-72 rounded-full bg-temple-saffron/10 blur-2xl pointer-events-none" aria-hidden="true" />
              <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
                {/* Sacred Hundi Photo */}
                <div className="lg:col-span-4 flex flex-col items-center justify-center">
                  <div className="relative w-64 h-80 sm:w-72 sm:h-96 rounded-[20px] overflow-hidden surface-hairline">
                    <img
                      src={imgEhundi}
                      alt="Arulmigu Manakula Vinayagar Temple — Sacred e-Hundi Offering Box"
                      width={1067}
                      height={1600}
                      loading="lazy"
                      className="w-full h-full object-cover object-center hover:scale-105 transition-transform duration-500"
                    />
                  </div>
                  <p className="mt-3 font-serif text-sm font-semibold tracking-wide text-[var(--ink)] text-center">
                    Maha Ganapathi Anugraha
                  </p>
                </div>

                {/* Value Prop + Hairline Feature Tiles */}
                <div className="lg:col-span-4 text-center lg:text-left space-y-5">
                  <div className="flex items-center justify-center lg:justify-start gap-2 text-temple-saffron font-script text-xl sm:text-2xl">
                    <span className="shrink-0 whitespace-nowrap" aria-hidden="true">⊰❖⊱</span>
                    <span>The Easiest Way to Serve Lord Vinayagar</span>
                    <span className="shrink-0 whitespace-nowrap" aria-hidden="true">⊰❖⊱</span>
                  </div>
                  <div className="space-y-1">
                    <h2 className="display-title font-serif text-4xl sm:text-5xl font-bold text-[var(--temple-green)] tracking-tight leading-none">
                      e-Hundi
                    </h2>
                    <p className="font-serif italic text-lg text-[var(--ink)] font-medium">
                      Your Devotion. Our Responsibility.
                    </p>
                  </div>
                  <p className="text-xs sm:text-sm text-[var(--ink-secondary)] leading-relaxed">
                    Offer your sacred kanikkai and hundi offerings directly into the devasthanam treasury
                    from anywhere across the globe with complete spiritual sanctity.
                  </p>
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    {[
                      { icon: <ShieldCheck size={17} className="text-[var(--accent)]" aria-hidden="true" />, title: 'Secure & Trusted', sub: 'Official Gateway' },
                      { icon: <Receipt size={17} className="text-[var(--accent)]" aria-hidden="true" />, title: 'Instant Receipt', sub: 'Tax Exemption 80G' },
                      { icon: <Landmark size={17} className="text-[var(--accent)]" aria-hidden="true" />, title: 'Temple Activities', sub: 'Annadhanam & Seva' },
                      { icon: <Globe size={17} className="text-[var(--accent)]" aria-hidden="true" />, title: 'Serve Anywhere', sub: 'Global Devotees' },
                    ].map(({ icon, title, sub }) => (
                      <div key={title} className="flex items-center gap-2.5 p-3 rounded-xl bg-[var(--surface-subtle)] surface-hairline text-left">
                        <div className="w-8 h-8 rounded-lg bg-[var(--surface)] surface-hairline flex items-center justify-center shrink-0">
                          {icon}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-xs text-[var(--ink)] leading-tight truncate">{title}</p>
                          <span className="text-[10px] text-[var(--ink-muted)] block truncate">{sub}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Donation Card */}
                <div className="lg:col-span-4">
                  <EHundiCard />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Services Section ──────────────────────────────────────────── */}
        <section className="py-10 lg:py-14 scroll-mt-24" id="services">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-1.5">
                <p className="eyebrow text-[var(--ink-muted)]">Our Services · Sacred Sevas</p>
                <h2 className="section-title font-serif text-2xl sm:text-3xl font-bold text-[var(--ink)]">
                  What we do and how we serve Lord Vinayagar
                </h2>
              </div>
              <Link
                to="/services"
                className="pressable inline-flex items-center gap-1.5 self-start sm:self-auto rounded-full bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--ink)] surface-hairline whitespace-nowrap"
              >
                <span>View All Services</span>
                <ArrowRight size={13} aria-hidden="true" />
              </Link>
            </div>

            {/* About strip with balanced landscape photos */}
            <div className="surface-card rounded-[24px] p-6 sm:p-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
                <div className="lg:col-span-4">
                  <div className="rounded-[18px] overflow-hidden surface-hairline aspect-[3/2]">
                    <img
                      src={imgServices1}
                      alt="Temple Sanctum Darshan"
                      width={1600}
                      height={1067}
                      loading="lazy"
                      className="w-full h-full object-cover object-center"
                    />
                  </div>
                </div>
                <div className="lg:col-span-4 space-y-4 text-center lg:text-left">
                  <h3 className="section-title font-serif text-2xl font-bold text-[var(--ink)]">
                    Arulmigu Manakula Vinayagar Devasthanam
                  </h3>
                  <p className="text-[var(--ink-secondary)] text-sm leading-relaxed">
                    Every day at the shrine is marked with sacred rituals following centuries-old Agama Shastra traditions.
                    From early morning Suprabhatham and Sahasranama archana to royal golden chariot processions, devotees
                    are invited to partake in timeless spiritual offerings.
                  </p>
                  <Link
                    to="/services"
                    className="pressable inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--ink)] text-white text-xs font-semibold hover:bg-black"
                  >
                    <span>Browse All Sevas</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </div>
                <div className="lg:col-span-4">
                  <div className="rounded-[18px] overflow-hidden surface-hairline aspect-[3/2]">
                    <img
                      src={imgServices2}
                      alt="Golden idol of Lord Vinayagar inside the sanctum"
                      width={1600}
                      height={1067}
                      loading="lazy"
                      className="w-full h-full object-cover object-center"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Services Manual Scroll Header & Controls */}
            <div className="flex items-center justify-between pt-1">
              <span className="eyebrow text-[var(--ink-muted)] tabular-nums">
                Browse Temple Sevas ({services.length})
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => scrollServices('left')}
                  aria-label="Scroll services left"
                  className="pressable w-9 h-9 rounded-full bg-[var(--surface)] surface-hairline flex items-center justify-center text-[var(--ink)] hover:bg-[var(--accent)] hover:text-white cursor-pointer"
                >
                  <ChevronLeft size={18} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollServices('right')}
                  aria-label="Scroll services right"
                  className="pressable w-9 h-9 rounded-full bg-[var(--surface)] surface-hairline flex items-center justify-center text-[var(--ink)] hover:bg-[var(--accent)] hover:text-white cursor-pointer"
                >
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Unified ServiceCard Carousel */}
            <div
              ref={scrollContainerRef}
              className="flex gap-5 overflow-x-auto -mx-3 px-3 pt-2 pb-5 no-scrollbar scroll-smooth items-stretch"
              style={{ scrollSnapType: 'x mandatory', scrollPaddingInline: '0.75rem' }}
            >
              {services.map((svc) => (
                <ServiceCard
                  key={svc.id}
                  service={svc}
                  headingAs="h3"
                  featured={svc.featured}
                  className="shrink-0 w-full sm:w-[calc((100%-1.25rem)/2)] lg:w-[calc((100%-2.5rem)/3)] xl:w-[calc((100%-3.75rem)/4)]"
                  style={{ scrollSnapAlign: 'start' }}
                />
              ))}
            </div>
          </div>
        </section>

        {/* ── Temple Timings ────────────────────────────────────────────── */}
        <section className="py-10 lg:py-14 scroll-mt-24" id="timings">
          <div className="max-w-5xl mx-auto px-4 sm:px-8 space-y-8">
            <div className="text-center space-y-1.5">
              <p className="eyebrow text-[var(--ink-muted)]">Daily Schedule</p>
              <h2 className="section-title font-serif text-2xl sm:text-3xl font-bold text-[var(--ink)]">
                Temple Darshan Timings
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              {TIMINGS.map((t, i) => (
                <div
                  key={t.session}
                  className="surface-card surface-card-interactive rounded-[22px] p-6 text-center flex flex-col justify-between items-center space-y-4"
                >
                  <div className="w-12 h-12 rounded-2xl bg-[var(--surface-subtle)] surface-hairline flex items-center justify-center text-[var(--accent)]" aria-hidden="true">
                    {i === 0 ? <Sunrise size={24} strokeWidth={1.75} /> : i === 1 ? <Sun size={24} strokeWidth={1.75} /> : <Sunset size={24} strokeWidth={1.75} />}
                  </div>
                  <div className="space-y-2">
                    <h3 className="font-serif text-lg font-bold text-[var(--ink)]">{t.session}</h3>
                    <span className="inline-flex items-center rounded-full bg-amber-500/12 px-3.5 py-1 text-xs font-semibold text-amber-800 tabular-nums">
                      {t.time}
                    </span>
                  </div>
                  <div className="w-full rounded-xl bg-[var(--surface-subtle)] p-3 surface-hairline text-xs text-[var(--ink-secondary)] leading-relaxed">
                    {t.note}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Gallery ───────────────────────────────────────────────────── */}
        <section className="py-10 lg:py-14 scroll-mt-24" id="gallery">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-8">
            <div className="text-center space-y-1.5">
              <p className="eyebrow text-[var(--ink-muted)]">Sacred Moments</p>
              <h2 className="section-title font-serif text-2xl sm:text-3xl font-bold text-[var(--ink)]">
                Photo Gallery
              </h2>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 sm:gap-5">
              {GALLERY_ITEMS.map((item) => (
                <div
                  key={item.alt}
                  className="surface-card surface-card-interactive rounded-[22px] p-2 group"
                >
                  <div className="overflow-hidden rounded-[16px] aspect-[3/2] bg-[var(--surface-muted)]">
                    <img
                      src={item.src}
                      alt={item.alt}
                      width={1600}
                      height={1067}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      loading="lazy"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── FAQ Section (below Photo Gallery) ─────────────────────────── */}
        <FaqSection id="faq" />
      </main>

      <Footer />
    </>
  )
}
