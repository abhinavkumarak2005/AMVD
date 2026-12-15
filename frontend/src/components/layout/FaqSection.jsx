import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, HelpCircle, ArrowRight } from 'lucide-react'

export const FAQ_ITEMS = [
  {
    q: 'What are the daily temple darshan timings?',
    a: 'The temple is open daily in the morning from 5:45 AM to 12:00 PM (Thiruvanandal Pooja, Kalasandhi Pooja, Ucchikala Pooja) and in the evening from 4:00 PM to 9:00 PM (Sayarakshai Pooja, Ardhajama Pooja). The sanctum remains closed for afternoon rest between 12:00 PM and 4:00 PM.',
  },
  {
    q: 'How do I book an online pooja or seva?',
    a: 'Browse our Services page, select your preferred seva, sign in to your devotee account, choose an available green date on the calendar and your preferred session, fill in devotee details within the 10-minute slot hold, and complete payment securely via Razorpay.',
  },
  {
    q: 'What is "Archanai (Online)" and do I need to visit in person?',
    a: 'Archanai (Online) is performed by temple priests on your behalf in your name and star—you do not need to attend the temple in person. You will be notified once the ritual has been performed.',
  },
  {
    q: 'Can I make an e-Hundi donation without creating an account?',
    a: 'Yes! On both the Homepage e-Hundi spotlight and the Donations page, you can choose "Donate Anonymously" for instant offerings, or log in to track all donations and download receipts anytime from your Devotee Dashboard.',
  },
  {
    q: 'How do I obtain an 80G Tax Exemption Certificate?',
    a: 'Qualifying donations and seva offerings above the temple threshold are eligible for Section 80G tax exemption. After a qualifying payment—or from your Devotee Dashboard under Bookings or Donations—click "Request 80G Certificate" and submit your PAN number and address.',
  },
  {
    q: 'Where can I download my official booking or donation receipt?',
    a: 'Logged-in devotees receive an email receipt and can download the A5 PDF receipt anytime from My Dashboard → Receipts.',
  },
  {
    q: 'What is the dress code and reporting time for in-person sevas?',
    a: 'Please report at the temple seva counter at least 30 minutes before your scheduled session with your booking reference. Traditional Indian temple attire (dhoti/kurta for men; saree/salwar for women) is strongly recommended.',
  },
]

export function FaqAccordion({ items = FAQ_ITEMS, idPrefix = 'faq' }) {
  const [openIndices, setOpenIndices] = useState([0])

  const toggleIndex = (idx) => {
    setOpenIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    )
  }

  return (
    <div className="space-y-3">
      {items.map((item, idx) => {
        const isOpen = openIndices.includes(idx)
        const panelId = `${idPrefix}-panel-${idx}`
        const btnId = `${idPrefix}-btn-${idx}`

        return (
          <div
            key={item.q}
            className="surface-card rounded-[20px] overflow-hidden transition-shadow"
          >
            <h3 className="m-0">
              <button
                id={btnId}
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => toggleIndex(idx)}
                className="pressable w-full flex items-center justify-between gap-4 px-5 py-4 sm:px-6 text-start cursor-pointer hover:bg-white/40 transition-colors"
              >
                <span className="font-serif text-base sm:text-[17px] font-bold text-[var(--ink)] leading-snug">
                  {item.q}
                </span>
                <span
                  className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center transition-all duration-200 ${
                    isOpen
                      ? 'bg-[var(--ink)] text-white rotate-180'
                      : 'bg-[var(--surface-subtle)] surface-hairline text-[var(--ink-secondary)]'
                  }`}
                  aria-hidden="true"
                >
                  <ChevronDown size={16} />
                </span>
              </button>
            </h3>
            <div
              id={panelId}
              role="region"
              aria-labelledby={btnId}
              hidden={!isOpen}
              className="border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)]/80 px-5 py-4 sm:px-6 text-sm text-[var(--ink-secondary)] leading-relaxed"
            >
              {item.a}
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default function FaqSection({ id = 'faq' }) {
  return (
    <section
      id={id}
      aria-labelledby="home-faq-heading"
      className="py-12 lg:py-16 scroll-mt-24"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="eyebrow text-[var(--ink-muted)] inline-flex items-center gap-1.5">
              <HelpCircle size={13} className="text-[var(--accent)]" aria-hidden="true" />
              <span>Devotee Help Desk</span>
            </p>
            <h2
              id="home-faq-heading"
              className="section-title font-serif text-2xl sm:text-3xl font-bold text-[var(--ink)]"
            >
              Frequently Asked Questions
            </h2>
            <p className="text-sm text-[var(--ink-secondary)] max-w-2xl">
              Answers to common questions about darshan hours, online seva bookings, e-Hundi offerings, and 80G tax exemption.
            </p>
          </div>
          <Link
            to="/faqs"
            className="pressable inline-flex items-center gap-1.5 self-start sm:self-auto rounded-full bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--ink)] surface-hairline whitespace-nowrap"
          >
            <span>Full FAQ Page</span>
            <ArrowRight size={13} aria-hidden="true" />
          </Link>
        </div>

        <FaqAccordion idPrefix="home-faq" />
      </div>
    </section>
  )
}
