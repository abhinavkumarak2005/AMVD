import React from 'react'
import Header from '../components/layout/Header'
import Footer from '../components/layout/Footer'
import TeamShowcase from '../components/team/TeamShowcase'
import baskarImg from '../assets/team/baskar.jpg'
import vikneshImg from '../assets/team/viknesh.jpeg'
import abhinavImg from '../assets/team/abhinav.jpg'
import jeishwanthImg from '../assets/team/jeishwanth.jpg'

const IT_TEAM_MEMBERS = [
  {
    id: 'baskar',
    name: 'Baskar Janakiraman G',
    role: 'CEO',
    organization: 'Blaze Technologies',
    image: baskarImg,
    imagePosition: '50% 18%',
  },
  {
    id: 'viknesh',
    name: 'Viknesh R S',
    role: 'Lead Developer 1',
    image: vikneshImg,
    imagePosition: '62% 20%',
  },
  {
    id: 'abhinav',
    name: 'ABHINAVKUMAR ILANGO',
    role: 'Lead Developer 2',
    image: abhinavImg,
    imagePosition: '50% 20%',
  },
  {
    id: 'jeishwant',
    name: 'JEISHVANTH B',
    role: 'Support Developer',
    image: jeishwanthImg,
    imagePosition: '50% 62%',
  },
]

export default function ItTeam() {
  return (
    <div className="min-h-dvh flex flex-col">
      <Header />
      <main id="main-content" tabIndex={-1} className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 pt-8 pb-16 space-y-6">
        <section aria-labelledby="it-team-heading" className="pt-2">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="eyebrow text-[var(--ink-muted)]">
                Technology &amp; Engineering · Arulmigu Manakula Vinayagar
              </p>
              <h1
                id="it-team-heading"
                className="display-title font-serif mt-2 text-4xl font-bold text-[var(--ink)] sm:text-5xl md:text-[54px]"
              >
                IT Team
              </h1>
              <p className="mt-2.5 text-sm sm:text-base text-[var(--ink-secondary)]">
                Meet the leadership and engineering team behind the temple&apos;s digital seva booking and e-Hundi portal.
              </p>
            </div>
            <div className="inline-flex items-center gap-2 self-start sm:self-auto rounded-full bg-[var(--surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] surface-hairline tabular-nums">
              <strong className="font-semibold text-[var(--ink)]">{IT_TEAM_MEMBERS.length}</strong>
              <span>team members</span>
            </div>
          </div>
        </section>

        <section aria-label="IT team showcase" className="pt-2">
          <TeamShowcase members={IT_TEAM_MEMBERS} />
        </section>
      </main>
      <Footer />
    </div>
  )
}
