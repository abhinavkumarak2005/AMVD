import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  ChevronLeft,
  ChevronRight,
  Search,
  Sparkles,
  X,
  ZoomIn,
} from 'lucide-react'
import Header from '../components/layout/Header'
import Footer from '../components/layout/Footer'
import { GANESHA_SECTIONS, GANESHA_TYPES } from '../data/ganeshaTypes'

const VALID_SECTIONS = new Set(['all', ...GANESHA_SECTIONS.map((s) => s.id)])

const SECTION_MAP = Object.fromEntries(GANESHA_SECTIONS.map((s) => [s.id, s]))

const TAB_ITEMS = [
  ...GANESHA_SECTIONS.map((s) => ({
    id: s.id,
    label: s.label,
    count: GANESHA_TYPES.filter((item) => item.section === s.id).length,
  })),
  {
    id: 'all',
    label: 'All Collections',
    count: GANESHA_TYPES.length,
  },
]

export default function TypesOfGanesha() {
  const [searchParams, setSearchParams] = useSearchParams()
  const paramSection = searchParams.get('section')
  const [activeTab, setActiveTab] = useState(
    paramSection && VALID_SECTIONS.has(paramSection) ? paramSection : '32-forms'
  )
  const [query, setQuery] = useState('')
  const [lightboxIndex, setLightboxIndex] = useState(null)

  const tabRefs = useRef({})
  const tablistRef = useRef(null)
  const dialogRef = useRef(null)
  const pressedOutsideRef = useRef(false)

  useEffect(() => {
    if (paramSection && VALID_SECTIONS.has(paramSection) && paramSection !== activeTab) {
      setActiveTab(paramSection)
    }
  }, [paramSection])

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId)
    setLightboxIndex(null)
    if (tabId === '32-forms') {
      setSearchParams({})
    } else {
      setSearchParams({ section: tabId })
    }
    requestAnimationFrame(() => {
      tabRefs.current[tabId]?.scrollIntoView?.({
        block: 'nearest',
        inline: 'nearest',
      })
    })
  }

  const handleTabKeyDown = (e, currentIdx) => {
    let nextIdx = null
    if (e.key === 'ArrowRight') nextIdx = (currentIdx + 1) % TAB_ITEMS.length
    else if (e.key === 'ArrowLeft') nextIdx = (currentIdx - 1 + TAB_ITEMS.length) % TAB_ITEMS.length
    else if (e.key === 'Home') nextIdx = 0
    else if (e.key === 'End') nextIdx = TAB_ITEMS.length - 1

    if (nextIdx !== null) {
      e.preventDefault()
      const nextTab = TAB_ITEMS[nextIdx]
      handleSelectTab(nextTab.id)
      requestAnimationFrame(() => {
        tabRefs.current[nextTab.id]?.focus()
      })
    }
  }

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase()
    return GANESHA_TYPES.filter((item) => {
      if (activeTab !== 'all' && item.section !== activeTab) return false
      if (!q) return true
      return (
        item.name.toLowerCase().includes(q) ||
        item.archiveTitle.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.tag.toLowerCase().includes(q)
      )
    })
  }, [activeTab, query])

  const activeSectionMeta = activeTab === 'all' ? null : SECTION_MAP[activeTab]
  const activeLightboxItem =
    lightboxIndex !== null && filteredItems[lightboxIndex] ? filteredItems[lightboxIndex] : null

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (activeLightboxItem) {
      if (!dialog.open) {
        dialog.showModal()
      }
    } else if (dialog.open) {
      dialog.close()
    }
  }, [activeLightboxItem])

  useEffect(() => {
    if (lightboxIndex === null) return
    const onKeyDown = (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        setLightboxIndex((idx) => (idx === null ? null : (idx + 1) % filteredItems.length))
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        setLightboxIndex((idx) =>
          idx === null ? null : (idx - 1 + filteredItems.length) % filteredItems.length
        )
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [lightboxIndex, filteredItems.length])

  const isPointerOutsideDialog = (e, dialog) => {
    const rect = dialog.getBoundingClientRect()
    return (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    )
  }

  return (
    <div className="min-h-dvh flex flex-col">
      <Header />

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 pt-8 pb-16 space-y-6"
      >
        {/* Editorial Header */}
        <section aria-labelledby="types-of-ganesha-heading" className="pt-2">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-3xl">
              <p className="eyebrow text-[var(--ink-muted)]">
                Sacred Iconography · Arulmigu Manakula Vinayagar
              </p>
              <h1
                id="types-of-ganesha-heading"
                className="display-title font-serif mt-2 text-3xl font-bold text-[var(--ink)] sm:text-4xl"
              >
                Types of Ganesha
              </h1>
              <p className="mt-2.5 text-sm sm:text-base text-[var(--ink-secondary)]">
                Explore the sacred gallery from our temple archives featuring the 32 traditional
                forms, historic sculptures throughout the world, and venerated idols of Lord Vinayagar.
              </p>
            </div>

            <div className="inline-flex items-center gap-2 self-start sm:self-auto rounded-full bg-[var(--surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] surface-hairline tabular-nums">
              <strong className="font-semibold text-[var(--ink)]">{filteredItems.length}</strong>
              <span>{filteredItems.length === 1 ? 'form shown' : 'forms shown'}</span>
            </div>
          </div>
        </section>

        {/* Tabs + Search Toolbar */}
        <div className="surface-card rounded-[20px] p-3.5 sm:p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            ref={tablistRef}
            role="tablist"
            aria-label="Types of Ganesha collections"
            className="flex items-center gap-1 rounded-xl bg-[var(--surface-muted)] p-1 overflow-x-auto no-scrollbar max-w-full flex-nowrap"
          >
            {TAB_ITEMS.map((tab, idx) => {
              const selected = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  ref={(el) => { tabRefs.current[tab.id] = el }}
                  id={`ganesha-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => handleSelectTab(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  className={`relative flex-none pressable rounded-lg px-3.5 py-2 text-xs whitespace-nowrap transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[var(--surface)] font-semibold text-[var(--ink)] shadow-sm border-b-2 border-[var(--accent)]'
                      : 'font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] border-b-2 border-transparent'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] tabular-nums ${
                      selected
                        ? 'bg-orange-50 text-[var(--accent)] font-bold'
                        : 'bg-[var(--surface-subtle)] text-[var(--ink-muted)]'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              )
            })}
          </div>

          <search className="w-full lg:w-72 shrink-0">
            <label htmlFor="ganesha-search" className="sr-only">
              Search Ganesha forms by name, region, or description
            </label>
            <div className="relative">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]"
                aria-hidden="true"
              />
              <input
                id="ganesha-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search form, place, description..."
                className="field-control w-full pl-9 pr-3 rounded-xl text-xs sm:text-sm"
              />
            </div>
          </search>
        </div>

        {/* Active Section Banner */}
        <div
          role="tabpanel"
          aria-labelledby={`ganesha-tab-${activeTab}`}
          className="space-y-5"
        >
          {activeSectionMeta && (
            <div className="surface-tile rounded-2xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <Sparkles size={14} className="text-[var(--accent)] shrink-0" aria-hidden="true" />
                  <h2 className="font-serif text-base sm:text-lg font-bold text-[var(--ink)]">
                    {activeSectionMeta.label}{' '}
                    <span className="text-xs font-sans font-semibold text-temple-gold ml-1">
                      · {activeSectionMeta.subtitle}
                    </span>
                  </h2>
                </div>
                <p className="text-xs sm:text-[13px] text-[var(--ink-secondary)] leading-relaxed">
                  {activeSectionMeta.description}
                </p>
              </div>
            </div>
          )}

          {/* Gallery Grid */}
          {filteredItems.length === 0 ? (
            <div className="surface-card rounded-[24px] p-10 text-center space-y-3">
              <p className="font-serif text-xl font-bold text-[var(--ink)]">
                No matching forms found
              </p>
              <p className="text-sm text-[var(--ink-secondary)]">
                No entries matched &ldquo;{query}&rdquo; in the current tab.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {activeTab !== 'all' && (
                  <button
                    type="button"
                    onClick={() => handleSelectTab('all')}
                    className="pressable px-4 py-2 rounded-full bg-[var(--accent)] text-white text-xs font-semibold cursor-pointer"
                  >
                    Search All {GANESHA_TYPES.length} Forms
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="pressable px-4 py-2 rounded-full bg-[var(--surface-subtle)] surface-hairline text-xs font-semibold text-[var(--ink)] cursor-pointer"
                >
                  Clear Search
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {filteredItems.map((item, idx) => {
                const secLabel = SECTION_MAP[item.section]?.label || ''
                const showArchiveTitle =
                  item.archiveTitle.toLowerCase() !== item.name.toLowerCase()

                return (
                  <article
                    key={item.id}
                    className="surface-card rounded-[22px] overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <button
                      type="button"
                      onClick={() => setLightboxIndex(idx)}
                      aria-label={`View full image and details for ${item.name}`}
                      className="group relative bg-[#FFF8E7] p-3 border-b border-[var(--border-subtle)] cursor-pointer text-left focus-visible:outline-none"
                    >
                      <img
                        src={item.image}
                        alt={`${item.name} (${secLabel})`}
                        width={291}
                        height={400}
                        loading={idx < 4 ? 'eager' : 'lazy'}
                        fetchPriority={idx === 0 ? 'high' : undefined}
                        decoding="async"
                        className="w-full aspect-[291/400] object-contain mx-auto rounded-lg transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute bottom-4 right-4 inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-semibold text-[var(--ink)] shadow-sm surface-hairline opacity-90 group-hover:opacity-100"
                      >
                        <ZoomIn size={11} />
                        <span>Enlarge</span>
                      </span>
                    </button>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-2.5">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center rounded-full bg-[#FFF8E7] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#7B1E1E] border border-[#E5C97B]/70">
                            {activeTab === 'all' ? `${secLabel} · ${item.tag}` : item.tag}
                          </span>
                          <span className="text-[11px] font-mono text-[var(--ink-muted)] tabular-nums">
                            #{String(item.order).padStart(2, '0')}
                          </span>
                        </div>

                        <h3 className="font-serif text-base sm:text-lg font-bold text-[var(--ink)] leading-snug">
                          {item.name}
                        </h3>

                        {showArchiveTitle && (
                          <p className="text-[10.5px] font-medium uppercase tracking-wide text-[var(--ink-muted)]">
                            {item.archiveTitle}
                          </p>
                        )}

                        <p className="text-xs sm:text-[13px] text-[var(--ink-secondary)] leading-relaxed pt-0.5">
                          {item.description}
                        </p>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </main>

      {/* Accessible Native Lightbox Dialog */}
      <dialog
        ref={dialogRef}
        closedby="any"
        aria-labelledby="ganesha-lightbox-title"
        onCancel={() => setLightboxIndex(null)}
        onPointerDown={(e) => {
          pressedOutsideRef.current = isPointerOutsideDialog(e, e.currentTarget)
        }}
        onPointerUp={(e) => {
          if (pressedOutsideRef.current && isPointerOutsideDialog(e, e.currentTarget)) {
            setLightboxIndex(null)
          }
          pressedOutsideRef.current = false
        }}
        className="p-0 m-auto bg-transparent max-w-2xl w-[calc(100%-2rem)] rounded-[24px]"
      >
        {activeLightboxItem && (
          <div
            className="bg-[var(--surface)] rounded-[24px] overflow-hidden surface-hairline"
            style={{ boxShadow: 'var(--shadow-modal)' }}
          >
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--border-subtle)] bg-[#FFF8E7]/70">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7B1E1E]">
                  {SECTION_MAP[activeLightboxItem.section]?.label} · {activeLightboxItem.tag}
                </p>
                <h1
                  id="ganesha-lightbox-title"
                  className="font-serif text-lg sm:text-xl font-bold text-[var(--ink)] truncate"
                >
                  {activeLightboxItem.name}
                </h1>
              </div>
              <button
                type="button"
                autoFocus
                onClick={() => setLightboxIndex(null)}
                aria-label="Close detail view"
                className="pressable w-9 h-9 rounded-full bg-white surface-hairline text-[var(--ink)] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
              <div className="sm:col-span-5 bg-[#FFF8E7] rounded-2xl p-3 border border-[#E5C97B]/60 flex items-center justify-center">
                <img
                  src={activeLightboxItem.image}
                  alt={activeLightboxItem.name}
                  width={291}
                  height={400}
                  className="max-h-[55vh] w-auto object-contain rounded-lg shadow-sm"
                />
              </div>

              <div className="sm:col-span-7 space-y-3">
                {activeLightboxItem.archiveTitle.toLowerCase() !==
                  activeLightboxItem.name.toLowerCase() && (
                  <div className="inline-block rounded-lg bg-[var(--surface-subtle)] surface-hairline px-2.5 py-1 text-[11px] font-medium uppercase tracking-wide text-[var(--ink-muted)]">
                    Temple Archive Title: {activeLightboxItem.archiveTitle}
                  </div>
                )}

                <p className="text-sm sm:text-[15px] text-[var(--ink-secondary)] leading-relaxed">
                  {activeLightboxItem.description}
                </p>

                <div className="pt-2 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)]">
                  <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                    {lightboxIndex + 1} of {filteredItems.length}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxIndex(
                          (lightboxIndex - 1 + filteredItems.length) % filteredItems.length
                        )
                      }
                      aria-label="Previous Ganesha form"
                      className="pressable inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--surface-subtle)] surface-hairline text-xs font-semibold text-[var(--ink)] cursor-pointer"
                    >
                      <ChevronLeft size={14} aria-hidden="true" />
                      <span>Prev</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxIndex((lightboxIndex + 1) % filteredItems.length)
                      }
                      aria-label="Next Ganesha form"
                      className="pressable inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--accent)] text-white text-xs font-semibold cursor-pointer"
                    >
                      <span>Next</span>
                      <ChevronRight size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </dialog>

      <Footer />
    </div>
  )
}
