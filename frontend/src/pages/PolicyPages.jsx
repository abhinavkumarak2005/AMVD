import React from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, HelpCircle, ShieldCheck, FileText, RotateCcw, Phone, Mail, MapPin } from 'lucide-react'
import Header from '../components/layout/Header'
import Footer from '../components/layout/Footer'
import { FaqAccordion } from '../components/layout/FaqSection'
import { TEMPLE_INFO } from '../lib/templeConfig'

function PolicyLayout({ icon: Icon, subtitle, title, lastUpdated, children }) {
  return (
    <div className="min-h-dvh flex flex-col">
      <Header />
      <main id="main-content" tabIndex={-1} className="flex-1 py-10 sm:py-14 px-4 sm:px-8">
        <div className="max-w-4xl mx-auto space-y-6">
          <Link
            to="/"
            className="pressable inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] surface-hairline"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Back to Homepage</span>
          </Link>

          <article className="surface-card rounded-[24px] p-6 sm:p-10 space-y-8">
            <header className="border-b border-[var(--border-subtle)] pb-6 space-y-2.5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--ink)] bg-[var(--surface-subtle)] px-3 py-1 rounded-full surface-hairline">
                <Icon size={14} className="text-[var(--accent)]" aria-hidden="true" />
                <span>{subtitle}</span>
              </div>
              <h1 className="display-title font-serif text-3xl sm:text-4xl font-bold text-[var(--ink)]">
                {title}
              </h1>
              {lastUpdated && (
                <p className="text-xs text-[var(--ink-muted)]">
                  {TEMPLE_INFO.name} • Reg: {TEMPLE_INFO.registration} • Updated {lastUpdated}
                </p>
              )}
            </header>

            <div className="space-y-6 text-sm text-[var(--ink-secondary)] leading-relaxed">
              {children}
            </div>

            <footer className="surface-tile rounded-2xl p-5 space-y-2 text-xs text-[var(--ink-secondary)]">
              <p className="font-semibold text-[var(--ink)]">Temple Administrative Office</p>
              <div className="flex flex-wrap gap-x-6 gap-y-2">
                <a href={TEMPLE_INFO.phoneHref} className="inline-flex items-center gap-1.5 hover:text-[var(--accent)] transition-colors">
                  <Phone size={13} className="text-[var(--accent)]" aria-hidden="true" />
                  <span>{TEMPLE_INFO.phoneDisplay}</span>
                </a>
                <a href={TEMPLE_INFO.emailHref} className="inline-flex items-center gap-1.5 hover:text-[var(--accent)] transition-colors">
                  <Mail size={13} className="text-[var(--accent)]" aria-hidden="true" />
                  <span>{TEMPLE_INFO.email}</span>
                </a>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin size={13} className="text-[var(--accent)]" aria-hidden="true" />
                  <span>{TEMPLE_INFO.address}</span>
                </span>
              </div>
            </footer>
          </article>
        </div>
      </main>
      <Footer />
    </div>
  )
}

function SectionBlock({ heading, children }) {
  return (
    <section className="space-y-2.5">
      <h2 className="section-title font-serif text-xl font-bold text-[var(--ink)]">{heading}</h2>
      {children}
    </section>
  )
}

export function PrivacyPolicy() {
  return (
    <PolicyLayout
      icon={ShieldCheck}
      subtitle="Official Trust Policy"
      title="Privacy Policy"
      lastUpdated="December 2026"
    >
      <SectionBlock heading="1. Overview">
        <p>
          {TEMPLE_INFO.name} (Registration No. {TEMPLE_INFO.registration}), located in Puducherry, respects the privacy
          of every devotee who visits our official portal for online pooja bookings, e-Hundi offerings, and temple updates.
          This policy explains what information we collect, why we collect it, and how it is protected.
        </p>
      </SectionBlock>

      <SectionBlock heading="2. Information We Collect">
        <ul className="list-disc pl-5 space-y-1.5">
          <li><strong>Devotee Account &amp; Booking Details:</strong> Full name, mobile number, email address, age, and family member names/relations supplied for seva sankalpam and booking confirmations.</li>
          <li><strong>Donation &amp; Tax Exemption Records:</strong> Contribution amounts, transaction references, and (when you request an 80G tax exemption certificate) your PAN number and residential address.</li>
          <li><strong>Newsletter Subscriptions:</strong> Your email address if you explicitly subscribe to darshan and festival updates.</li>
          <li><strong>Technical &amp; Audit Logs:</strong> Basic session security logs and page/activity records needed to safeguard booking slot integrity and prevent abuse.</li>
        </ul>
      </SectionBlock>

      <SectionBlock heading="3. Payment Security">
        <p>
          All online seva and e-Hundi payments are processed securely through authorized payment gateways (Razorpay).
          We do not store your credit/debit card numbers, CVV, UPI PINs, or net-banking credentials on our servers.
        </p>
      </SectionBlock>

      <SectionBlock heading="4. How We Use Your Information">
        <ul className="list-disc pl-5 space-y-1.5">
          <li>To confirm seva slots, perform temple rituals in your family&apos;s name, and issue official digital receipts.</li>
          <li>To process 80G tax exemption certificates when requested for qualifying offerings.</li>
          <li>To send essential transactional notifications (booking confirmations, schedule changes, or refund updates).</li>
        </ul>
      </SectionBlock>

      <SectionBlock heading="5. Data Sharing & Retention">
        <p>
          We never sell, rent, or trade devotee information to third parties. Information is shared solely with trusted
          infrastructure providers (payment gateway, database, and email delivery services) strictly to fulfill your booking
          or statutory temple accounting requirements. You may contact the temple office at{' '}
          <a href={TEMPLE_INFO.emailHref} className="text-[var(--accent)] font-semibold underline">{TEMPLE_INFO.email}</a>{' '}
          to update your profile or request correction of your records.
        </p>
      </SectionBlock>
    </PolicyLayout>
  )
}

export function TermsAndConditions() {
  return (
    <PolicyLayout
      icon={FileText}
      subtitle="Devotee Guidelines"
      title="Terms & Conditions"
      lastUpdated="December 2026"
    >
      <SectionBlock heading="1. Acceptance of Terms">
        <p>
          By booking a pooja/seva or contributing to the e-Hundi on the official portal of {TEMPLE_INFO.name},
          you agree to abide by these Terms &amp; Conditions and the traditional customs of the temple.
        </p>
      </SectionBlock>

      <SectionBlock heading="2. Seva Booking & Slot Rules">
        <ul className="list-disc pl-5 space-y-1.5">
          <li><strong>Advance Booking:</strong> Sevas must be booked according to each service&apos;s minimum advance booking window (typically 1 to 5 days prior).</li>
          <li><strong>10-Minute Slot Hold:</strong> Selected slots are temporarily held for 10 minutes during checkout. Unpaid holds expire automatically and return to public availability.</li>
          <li><strong>Reporting Time:</strong> For in-person sevas, devotees should arrive at the temple seva counter at least 30 minutes before the scheduled session with their booking reference or receipt.</li>
          <li><strong>Archanai (Online):</strong> For online Archanai booked without in-person attendance, the temple priests perform the archanai in the devotee&apos;s name and send notification upon completion.</li>
          <li><strong>Schedule Conflicts:</strong> Certain rituals (such as Kaapu, Kavasam, Chariot, and Homam) follow Agama rules and temple calendar restrictions; bookings requiring administrative approval are subject to confirmation by the temple office.</li>
        </ul>
      </SectionBlock>

      <SectionBlock heading="3. Temple Etiquette & Dress Code">
        <p>
          Devotees attending rituals inside the sanctum premises are requested to wear modest, traditional attire
          (such as dhoti/kurta or formal trousers for men, and saree, salwar kameez, or modest traditional wear for women)
          and follow all queue, photography, and sanctum guidelines set by temple authorities.
        </p>
      </SectionBlock>

      <SectionBlock heading="4. Non-Transferability & Force Majeure">
        <p>
          Confirmed seva bookings are registered specifically in the named devotees&apos; details and are non-transferable.
          During major temple festivals, Kumbabhishekam, or unforeseen civic/Agama requirements, the temple administration
          reserves the right to reschedule or adjust session timings with prior notice to registered devotees.
        </p>
      </SectionBlock>
    </PolicyLayout>
  )
}

export function RefundPolicy() {
  return (
    <PolicyLayout
      icon={RotateCcw}
      subtitle="Offerings & Settlements"
      title="Refund & Cancellation Policy"
      lastUpdated="December 2026"
    >
      <SectionBlock heading="1. General Non-Refundable Policy">
        <p>
          All completed e-Hundi kanikkai contributions and confirmed seva offerings are sacred donations dedicated
          toward daily temple rituals, Annadhanam, and maintenance of {TEMPLE_INFO.name}. Once payment is successfully
          captured and a booking or receipt is confirmed, contributions are generally non-refundable and non-cancellable.
        </p>
      </SectionBlock>

      <SectionBlock heading="2. Pending Payment Holds">
        <p>
          If you initiate a seva booking but have not yet completed payment, you may cancel the pending booking from
          your Devotee Dashboard or allow the 10-minute slot hold to expire automatically. No charge is settled unless
          payment is authorized.
        </p>
      </SectionBlock>

      <SectionBlock heading="3. Failed, Duplicate, or Debited Transactions">
        <ul className="list-disc pl-5 space-y-1.5">
          <li>If funds are debited from your bank/UPI/card account due to a network interruption without generating a confirmed booking or donation receipt, the payment gateway typically auto-reverses the amount within <strong>5–7 business days</strong>.</li>
          <li>For duplicate charges or uncredited debits, please email your transaction reference, payment ID, and date to{' '}
            <a href={TEMPLE_INFO.emailHref} className="text-[var(--accent)] font-semibold underline">{TEMPLE_INFO.email}</a>{' '}
            or call <a href={TEMPLE_INFO.phoneHref} className="text-[var(--accent)] font-semibold underline">{TEMPLE_INFO.phoneDisplay}</a> within 7 days.
          </li>
        </ul>
      </SectionBlock>

      <SectionBlock heading="4. Temple-Initiated Cancellations">
        <p>
          In the rare event that a confirmed seva cannot be performed or an approval-gated booking (such as conflicting
          Homam/Chariot dates) is declined by temple administration, a full refund will be initiated back to your
          original payment source via Razorpay, and confirmation will be sent to your registered email.
        </p>
      </SectionBlock>
    </PolicyLayout>
  )
}

export function FaqsPage() {
  return (
    <PolicyLayout
      icon={HelpCircle}
      subtitle="Devotee Help Desk"
      title="Frequently Asked Questions"
      lastUpdated="December 2026"
    >
      <p className="text-[var(--ink-secondary)]">
        Find answers to common questions about darshan hours, online seva bookings, e-Hundi offerings, receipts, and 80G tax exemption.
      </p>

      <FaqAccordion idPrefix="page-faq" />

      <div className="pt-2 flex flex-wrap gap-3">
        <Link
          to="/services"
          className="pressable inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold shadow-sm"
        >
          Browse Pooja Services
        </Link>
        <Link
          to="/donations"
          className="pressable inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--temple-green)] hover:bg-[#3D491E] text-white text-xs font-semibold shadow-sm"
        >
          Contribute to e-Hundi
        </Link>
      </div>
    </PolicyLayout>
  )
}
