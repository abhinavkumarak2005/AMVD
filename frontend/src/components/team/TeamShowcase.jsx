import React, { useState } from 'react'

export default function TeamShowcase({ members = [] }) {
  const [activeId, setActiveId] = useState(null)

  const col1 = members.filter((_, i) => i % 2 === 0)
  const col2 = members.filter((_, i) => i % 2 === 1)

  const handleToggle = (id) => {
    setActiveId((prev) => (prev === id ? null : id))
  }

  return (
    <div className="w-full max-w-5xl mx-auto py-4 sm:py-6 px-2 sm:px-4 select-none">
      {/* Mobile View: Full-color portraits stacked vertically with name & position right below each photo */}
      <div className="flex flex-col gap-8 w-full max-w-xs mx-auto md:hidden">
        {members.map((member) => (
          <article key={member.id} className="flex flex-col items-center text-center">
            <div className="w-full aspect-[4/4.4] overflow-hidden rounded-2xl ring-1 ring-black/10 shadow-sm">
              <img
                src={member.image}
                alt={member.name}
                className="w-full h-full object-cover"
                style={{ objectPosition: member.imagePosition || '50% 25%' }}
              />
            </div>
            <div className="mt-3.5 space-y-1">
              <h2 className="font-serif text-xl font-bold text-[var(--ink)] leading-snug tracking-tight">
                {member.name}
              </h2>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--ink-muted)]">
                {member.role}
              </p>
              {member.organization && (
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
                  {member.organization}
                </p>
              )}
            </div>
          </article>
        ))}
      </div>

      {/* Desktop View: Staggered interactive grayscale-to-color grid + member directory */}
      <div className="hidden md:flex md:flex-row md:items-start md:justify-center md:gap-14 lg:gap-16">
        {/* Left: Staggered Portrait Grid */}
        <div className="flex gap-4 flex-shrink-0 justify-center">
          {/* Column 1 */}
          <div className="flex flex-col gap-4">
            {col1.map((member) => (
              <PhotoCard
                key={member.id}
                member={member}
                className="w-[196px] h-[218px]"
                activeId={activeId}
                onHover={setActiveId}
                onTap={handleToggle}
              />
            ))}
          </div>

          {/* Column 2 */}
          <div className="flex flex-col gap-4 mt-[64px]">
            {col2.map((member) => (
              <PhotoCard
                key={member.id}
                member={member}
                className="w-[206px] h-[228px]"
                activeId={activeId}
                onHover={setActiveId}
                onTap={handleToggle}
              />
            ))}
          </div>
        </div>

        {/* Right: Member Directory */}
        <div className="flex flex-col gap-6 pt-6 w-auto flex-initial">
          {members.map((member) => (
            <MemberRow
              key={member.id}
              member={member}
              activeId={activeId}
              onHover={setActiveId}
              onTap={handleToggle}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

function PhotoCard({ member, className, activeId, onHover, onTap }) {
  const isActive = activeId === member.id
  const isDimmed = activeId !== null && !isActive

  return (
    <button
      type="button"
      onClick={() => onTap(member.id)}
      onMouseEnter={() => onHover(member.id)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(member.id)}
      onBlur={() => onHover(null)}
      aria-label={`${member.name} — ${member.role}${member.organization ? `, ${member.organization}` : ''}`}
      className={`overflow-hidden rounded-2xl cursor-pointer flex-shrink-0 transition-all duration-300 ring-1 ring-black/10 p-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${className} ${
        isDimmed ? 'opacity-60' : 'opacity-100'
      }`}
    >
      <img
        src={member.image}
        alt={member.name}
        className="w-full h-full object-cover transition-all duration-500"
        style={{
          objectPosition: member.imagePosition || '50% 25%',
          filter: isActive ? 'grayscale(0) brightness(1)' : 'grayscale(1) brightness(0.77)',
          transform: isActive ? 'scale(1.03)' : 'scale(1)',
        }}
      />
    </button>
  )
}

function MemberRow({ member, activeId, onHover, onTap }) {
  const isActive = activeId === member.id
  const isDimmed = activeId !== null && !isActive

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onTap(member.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onTap(member.id)
        }
      }}
      onMouseEnter={() => onHover(member.id)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(member.id)}
      onBlur={() => onHover(null)}
      className={`cursor-pointer transition-opacity duration-300 rounded-xl px-2 py-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
        isDimmed ? 'opacity-50' : 'opacity-100'
      }`}
    >
      {/* Indicator pill + Name */}
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className={`h-3 rounded-[5px] flex-shrink-0 transition-all duration-300 ${
            isActive ? 'bg-[var(--ink)] w-6' : 'bg-[var(--ink)]/25 w-4'
          }`}
        />
        <span
          className={`font-serif text-lg md:text-[20px] font-bold leading-snug tracking-tight transition-colors duration-300 ${
            isActive ? 'text-[var(--ink)]' : 'text-[var(--ink)]/80'
          }`}
        >
          {member.name}
        </span>
      </div>

      {/* Role & Organization */}
      <div className="mt-1.5 pl-7 space-y-0.5">
        <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--ink-muted)]">
          {member.role}
        </p>
        {member.organization && (
          <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
            {member.organization}
          </p>
        )}
      </div>
    </div>
  )
}
