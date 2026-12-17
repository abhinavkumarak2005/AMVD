import React, { useState, useEffect, useMemo } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { Phone, Search, RotateCcw, LayoutGrid, List, ChevronDown, ArrowRight } from 'lucide-react'
import Header from '../components/layout/Header'
import Footer from '../components/layout/Footer'
import ServiceCard from '../components/booking/ServiceCard'
import templeIcon from '../assets/temple.png'
import { TEMPLE_INFO } from '../lib/templeConfig'
import { formatAdvanceDays, formatCategory } from '../lib/formatters'

export default function Services() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [activeCategory, setActiveCategory] = useState('All')
  const [query, setQuery] = useState('')
  const [viewMode, setViewMode] = useState('bento')
  const [expandedIds, setExpandedIds] = useState(() => new Set())
  const [catalogue, setCatalogue] = useState([])
  const [categories, setCategories] = useState(['All'])
  const [loading, setLoading] = useState(true)

  const toggleExpanded = (id) => {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  useEffect(() => {
    async function fetchServices() {
      try {
        const res = await fetch(`${import.meta.env.VITE_API_URL}/api/bookings/services`)
        if (res.ok) {
          const data = await res.json()
          const mapped = data.map((s) => {
            let sessionText = 'Any'
            if (Array.isArray(s.sessions) && s.sessions.length > 0) {
              sessionText = s.sessions.join(', ')
            } else if (s.session_type) {
              sessionText = s.session_type
            }

            return {
              id: s.id,
              name: s.name,
              category: formatCategory(s.category, 'General'),
              session: sessionText,
              sessions: s.sessions,
              maxPersons: s.max_persons || 1,
              advanceDays: s.advance_days || 1,
              price: s.price_rupees || 0,
            }
          })
          setCatalogue(mapped)
          const uniqueCats = ['All', ...new Set(mapped.map((s) => s.category))]
          setCategories(uniqueCats)

          const requestedCat = searchParams.get('category')
          if (requestedCat) {
            const matched = uniqueCats.find(
              (c) => c.toLowerCase() === requestedCat.trim().toLowerCase()
            )
            if (matched) setActiveCategory(matched)
          }
        } else {
          console.error('Failed to fetch services: API returned', res.status)
        }
      } catch (e) {
        console.error('Failed to fetch services', e)
      } finally {
        setLoading(false)
      }
    }
    fetchServices()
  }, [])

  useEffect(() => {
    const requestedCat = searchParams.get('category')
    if (!requestedCat) {
      setActiveCategory('All')
      return
    }
    const matched = categories.find(
      (c) => c.toLowerCase() === requestedCat.trim().toLowerCase()
    )
    if (matched) setActiveCategory(matched)
  }, [searchParams, categories])

  const handleSelectCategory = (cat) => {
    setActiveCategory(cat)
    if (cat === 'All') {
      setSearchParams({})
    } else {
      setSearchParams({ category: cat })
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return catalogue.filter((s) => {
      if (activeCategory !== 'All' && s.category !== activeCategory) return false
      if (!q) return true
      return (
        s.name.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.session.toLowerCase().includes(q)
      )
    })
  }, [catalogue, activeCategory, query])

  return (
    <div className="min-h-dvh flex flex-col">
      <Header />
      <main id="main-content" tabIndex={-1} className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 pt-8 pb-16 space-y-6">
        {/* Clean Editorial Header matching Final yr project */}
        <section aria-labelledby="services-heading" className="pt-2">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="eyebrow text-[var(--ink-muted)]">
                Divine Services · Arulmigu Manakula Vinayagar
              </p>
              <h1
                id="services-heading"
                className="display-title font-serif mt-2 text-3xl font-bold text-[var(--ink)] sm:text-4xl"
              >
                Book Your Sacred Service
              </h1>
              <p className="mt-2.5 text-sm sm:text-base text-[var(--ink-secondary)]">
                Select a pooja or seva, review session timings and advance booking rules, and reserve your slot online.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
              {!loading && (
                <div className="inline-flex items-center gap-2 rounded-full bg-[var(--surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] surface-hairline tabular-nums">
                  <strong className="font-semibold text-[var(--ink)]">{filtered.length}</strong>
                  <span>{filtered.length === 1 ? 'seva shown' : 'sevas shown'}</span>
                </div>
              )}

              <div
                role="group"
                aria-label="Services layout view"
                className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-muted)] p-1 surface-hairline"
              >
                <button
                  type="button"
                  onClick={() => setViewMode('bento')}
                  aria-pressed={viewMode === 'bento'}
                  className={`pressable inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs transition-all cursor-pointer ${
                    viewMode === 'bento'
                      ? 'bg-[var(--surface)] font-semibold text-[var(--ink)] shadow-sm'
                      : 'font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                  }`}
                >
                  <LayoutGrid size={13} aria-hidden="true" />
                  <span>Bento</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-pressed={viewMode === 'list'}
                  className={`pressable inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs transition-all cursor-pointer ${
                    viewMode === 'list'
                      ? 'bg-[var(--surface)] font-semibold text-[var(--ink)] shadow-sm'
                      : 'font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                  }`}
                >
                  <List size={13} aria-hidden="true" />
                  <span>List</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Filter & Search Toolbar Card (modeled on ConfirmedTeamsView.tsx) */}
        <div className="surface-card rounded-[20px] p-3.5 sm:p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label="Filter services by category"
            className="flex items-center gap-1 rounded-xl bg-[var(--surface-muted)] p-1 overflow-x-auto no-scrollbar max-w-full"
          >
            {categories.map((cat) => {
              const active = activeCategory === cat
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleSelectCategory(cat)}
                  aria-pressed={active}
                  className={`pressable rounded-lg px-3 py-1.5 text-xs whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                    active
                      ? 'bg-[var(--surface)] font-semibold text-[var(--ink)] shadow-sm'
                      : 'font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                  }`}
                >
                  {cat}
                </button>
              )
            })}
          </div>

          <search className="w-full lg:w-72 shrink-0">
            <label htmlFor="services-search" className="sr-only">
              Search pooja services by name, category, or session
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
                aria-hidden="true"
              />
              <input
                id="services-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search seva or session..."
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="field-control w-full rounded-xl pl-10 pr-4 text-sm"
              />
            </div>
          </search>
        </div>

        {/* Service Cards Grid */}
        {loading ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="surface-card rounded-[22px] p-5 h-72 animate-pulse space-y-4">
                <div className="flex justify-between">
                  <div className="h-6 w-20 rounded-full bg-[var(--surface-muted)]" />
                  <div className="h-6 w-14 rounded-full bg-[var(--surface-muted)]" />
                </div>
                <div className="h-10 w-3/4 rounded-xl bg-[var(--surface-muted)]" />
                <div className="h-14 rounded-xl bg-[var(--surface-muted)]" />
                <div className="grid grid-cols-2 gap-2">
                  <div className="h-12 rounded-xl bg-[var(--surface-muted)]" />
                  <div className="h-12 rounded-xl bg-[var(--surface-muted)]" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="surface-card rounded-[22px] p-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-muted)] p-2">
              <img
                src={templeIcon}
                alt=""
                aria-hidden="true"
                width={28}
                height={28}
                className="h-7 w-7 object-contain opacity-75"
              />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-[var(--ink)]">No Matching Sevas Found</h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--ink-muted)]">
              Try clearing your search keyword or switching back to all service categories.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('')
                handleSelectCategory('All')
              }}
              className="pressable mt-5 inline-flex items-center gap-1.5 rounded-full bg-[var(--ink)] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Filters</span>
            </button>
          </div>
        ) : viewMode === 'list' ? (
          <div className="surface-card rounded-[22px] divide-y divide-[var(--border-subtle)] overflow-hidden">
            {filtered.map((svc) => {
              const isExpanded = expandedIds.has(svc.id)
              const isOnline = (svc.name || '').toLowerCase().includes('online')
              return (
                <div key={svc.id} className="transition-colors">
                  <button
                    type="button"
                    onClick={() => toggleExpanded(svc.id)}
                    aria-expanded={isExpanded}
                    aria-controls={`seva-list-detail-${svc.id}`}
                    className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-[var(--surface-subtle)]/80 transition-colors cursor-pointer"
                  >
                    <span className="font-serif text-base sm:text-[17px] font-bold text-[var(--ink)] leading-snug">
                      {svc.name}
                    </span>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="inline-flex items-center rounded-full bg-emerald-600/12 px-3 py-1 text-xs sm:text-sm font-semibold text-emerald-800 tabular-nums">
                        ₹{Number(svc.price).toLocaleString('en-IN')}
                      </span>
                      <ChevronDown
                        size={16}
                        aria-hidden="true"
                        className={`text-[var(--ink-muted)] transition-transform duration-200 ${
                          isExpanded ? 'rotate-180 text-[var(--ink)]' : ''
                        }`}
                      />
                    </div>
                  </button>

                  {isExpanded && (
                    <div
                      id={`seva-list-detail-${svc.id}`}
                      className="px-5 pb-4 pt-1 bg-[var(--surface-subtle)]/50 border-t border-[var(--border-subtle)] space-y-3"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div className="rounded-xl bg-[var(--surface)] px-3.5 py-2.5 surface-hairline">
                          <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                            Session
                          </span>
                          <span className="mt-0.5 block text-xs font-semibold text-[var(--ink)] leading-snug">
                            {svc.session}
                          </span>
                        </div>
                        <div className="rounded-xl bg-[var(--surface)] px-3.5 py-2.5 surface-hairline">
                          <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                            Max Persons
                          </span>
                          <span className="mt-0.5 block text-xs font-semibold text-[var(--ink)] tabular-nums">
                            {svc.maxPersons}
                          </span>
                        </div>
                        <div className="rounded-xl bg-[var(--surface)] px-3.5 py-2.5 surface-hairline">
                          <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                            Book Ahead
                          </span>
                          <span className="mt-0.5 block text-xs font-semibold text-[var(--ink)] tabular-nums">
                            {formatAdvanceDays(svc.advanceDays)}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center rounded-full bg-[var(--ink)] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                            {svc.category}
                          </span>
                          <span className="text-xs font-medium text-[var(--ink-muted)]">
                            {isOnline ? 'Performed in absentia' : 'Temple counter seva'}
                          </span>
                        </div>

                        <Link
                          to={`/book/${svc.id}`}
                          className="pressable inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] px-4 py-1.5 text-xs font-semibold text-white shadow-sm whitespace-nowrap"
                        >
                          <span>Book Now</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 items-stretch">
            {filtered.map((svc) => (
              <ServiceCard key={svc.id} service={svc} headingAs="h2" />
            ))}
          </div>
        )}

        {/* Info Strip */}
        <div className="surface-card rounded-[20px] px-5 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--ink-secondary)]">
          <p>
            Booking is confirmed only after payment completion. Please report at the temple counter 30 minutes prior for in-person sevas.
          </p>
          <a
            href={TEMPLE_INFO.phoneHref}
            className="pressable inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink)] surface-hairline whitespace-nowrap shrink-0"
          >
            <Phone size={12} className="text-[var(--accent)]" aria-hidden="true" />
            <span>Help Desk: {TEMPLE_INFO.phoneDisplay}</span>
          </a>
        </div>
      </main>
      <Footer />
    </div>
  )
}
