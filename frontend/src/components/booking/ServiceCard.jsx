import React from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Sparkles } from 'lucide-react'
import templeIcon from '../../assets/temple.png'
import { formatAdvanceDays, formatCategory } from '../../lib/formatters'

export default function ServiceCard({
  service,
  headingAs: Heading = 'h2',
  featured = false,
  className = '',
  style,
}) {
  const category = formatCategory(service.category, 'Pooja')
  const sessionText = Array.isArray(service.sessions) && service.sessions.length > 0
    ? service.sessions.join(', ')
    : service.session || service.session_type || 'Any'
  const maxPersons = service.maxPersons ?? service.max_persons ?? 1
  const advanceDays = service.advanceDays ?? service.advance_days ?? 1
  const price = service.price ?? service.price_rupees ?? 0
  const isOnline = (service.name || '').toLowerCase().includes('online')

  return (
    <article
      style={style}
      className={`surface-card surface-card-interactive group rounded-[22px] p-5 flex flex-col justify-between h-full ${
        featured ? 'ring-2 ring-temple-gold/60' : ''
      } ${className}`}
    >
      <div>
        {/* Top Pills Row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center rounded-full bg-[var(--ink)] px-3 py-1 text-[11px] font-semibold text-white truncate">
              {category}
            </span>
            {featured && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800 whitespace-nowrap">
                <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                <span>Popular</span>
              </span>
            )}
          </div>
          <span className="inline-flex items-center rounded-full bg-emerald-600/12 px-3 py-1 text-xs font-semibold text-emerald-800 tabular-nums shrink-0">
            ₹{Number(price).toLocaleString('en-IN')}
          </span>
        </div>

        {/* Title & Icon Tile */}
        <div className="mt-4 flex items-start gap-3">
          <div className="w-10 h-10 shrink-0 rounded-xl bg-[var(--surface-subtle)] surface-hairline flex items-center justify-center p-1.5">
            <img
              src={templeIcon}
              alt=""
              aria-hidden="true"
              width={28}
              height={28}
              className="w-7 h-7 object-contain"
            />
          </div>
          <Heading className="section-title font-serif text-[17px] font-bold text-[var(--ink)] leading-snug group-hover:text-[var(--accent)] transition-colors">
            {service.name || service.title}
          </Heading>
        </div>

        {/* Hairline Sub-Boxes (modeled on Final yr project card rows) */}
        <div className="mt-4 space-y-2">
          <div className="rounded-xl bg-[var(--surface-subtle)] px-3.5 py-2.5 surface-hairline">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Session
            </span>
            <span className="mt-0.5 block text-xs font-semibold text-[var(--ink)] leading-snug">
              {sessionText}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-[var(--surface-subtle)] px-3 py-2 surface-hairline">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                Max Persons
              </span>
              <span className="mt-0.5 block text-xs font-semibold text-[var(--ink)] tabular-nums">
                {maxPersons}
              </span>
            </div>
            <div className="rounded-xl bg-[var(--surface-subtle)] px-3 py-2 surface-hairline">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                Book Ahead
              </span>
              <span className="mt-0.5 block text-xs font-semibold text-[var(--ink)] tabular-nums">
                {formatAdvanceDays(advanceDays)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Footer CTA Row */}
      <div className="mt-5 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3.5">
        <span className="text-[11px] font-medium text-[var(--ink-muted)]">
          {isOnline ? 'Performed in absentia' : 'Temple counter seva'}
        </span>
        <Link
          to={`/book/${service.id}`}
          className={`pressable inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-white shadow-sm whitespace-nowrap ${
            featured
              ? 'bg-[var(--temple-green)] hover:bg-[#3d491e]'
              : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)]'
          }`}
        >
          <span>Book Now</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </article>
  )
}
