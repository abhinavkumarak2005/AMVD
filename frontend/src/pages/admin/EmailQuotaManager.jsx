import React, { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Mail, RefreshCw, ShieldCheck, Clock, Send, AlertCircle, Loader2 } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'
import { toast } from 'sonner'

const fadePage = {
  hidden: { opacity: 0, y: 12 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] } },
}

export default function EmailQuotaManager() {
  const [emailQuota, setEmailQuota] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const fetchEmailQuota = async (isManual = false) => {
    try {
      if (isManual) setRefreshing(true)
      else setLoading(true)
      setError('')

      const { data: session } = await supabase.auth.getSession()
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/admin/email-quota`, {
        headers: { Authorization: `Bearer ${session?.session?.access_token}` },
      })

      if (res.status === 401) {
        window.dispatchEvent(new CustomEvent('admin:session-expired'))
        return
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.detail || 'Failed to load live email quota')
      }

      const data = await res.json()
      setEmailQuota(data)
      if (isManual) toast.success('Live email & OTP quota refreshed')
    } catch (err) {
      setError(err.message || 'Unable to fetch live Resend quota')
      if (isManual) toast.error(err.message || 'Failed to refresh quota')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    fetchEmailQuota(false)
  }, [])

  const monthlyPercent = emailQuota
    ? Math.min(100, Math.round((emailQuota.monthly_sent / Math.max(1, emailQuota.monthly_limit)) * 100))
    : 0
  const dailyUsed = emailQuota
    ? Math.max(0, emailQuota.daily_otp_limit - emailQuota.daily_otp_remaining)
    : 0
  const dailyPercent = emailQuota
    ? Math.min(100, Math.round((dailyUsed / Math.max(1, emailQuota.daily_otp_limit)) * 100))
    : 0

  return (
    <motion.div variants={fadePage} initial="hidden" animate="visible" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-apple-ink">OTP &amp; Email Quota</h1>
          <p className="text-sm text-apple-muted mt-0.5">
            Live Resend HTTPS delivery status, monthly email allowance, and daily OTP limits.
          </p>
        </div>
        <button
          type="button"
          onClick={() => fetchEmailQuota(true)}
          disabled={loading || refreshing}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-semibold text-apple-ink shadow-sm transition-colors self-start sm:self-auto disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} aria-hidden="true" />
          <span>{refreshing ? 'Refreshing...' : 'Refresh Live'}</span>
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2.5 text-red-800 text-sm">
          <AlertCircle size={18} className="shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold">Unable to load live quota</p>
            <p className="text-xs text-red-700 mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="apple-card py-20 flex flex-col items-center justify-center gap-2 text-apple-muted">
          <Loader2 size={24} className="animate-spin text-temple-saffron" />
          <span className="text-xs">Fetching live Resend usage...</span>
        </div>
      ) : emailQuota ? (
        <>
          {/* Provider & Domain Summary */}
          <div className="apple-card p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200/70 flex items-center justify-center text-temple-saffron shrink-0">
                  <Mail size={19} aria-hidden="true" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base font-semibold text-apple-ink">Resend Transactional Delivery</h2>
                    {emailQuota.domain_status && (
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                          emailQuota.domain_status === 'verified'
                            ? 'bg-green-100 text-green-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {emailQuota.domain} · {emailQuota.domain_status}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-apple-muted mt-0.5">
                    {emailQuota.month_label} &bull; Sender: <span className="font-medium text-apple-ink">{emailQuota.sender}</span> &bull; Source:{' '}
                    {emailQuota.source === 'resend_live_api' ? 'Resend Live API' : 'Database Tracker'}
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/70 self-start sm:self-auto">
                <ShieldCheck size={14} aria-hidden="true" />
                <span>{emailQuota.provider === 'resend_https' ? 'HTTPS Port 443 Active' : 'SMTP Mode'}</span>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              {/* Monthly Email Quota */}
              <div className="p-4 rounded-xl bg-gray-50/80 border border-gray-100 space-y-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-medium text-apple-muted">Available Emails This Month</span>
                  <span className="text-xs font-semibold text-apple-ink tabular-nums">
                    {emailQuota.monthly_sent.toLocaleString()} sent / {emailQuota.monthly_limit.toLocaleString()}
                  </span>
                </div>
                <p className="text-3xl font-bold text-temple-green tabular-nums">
                  {emailQuota.monthly_remaining.toLocaleString()} left
                </p>
                <div className="h-2.5 w-full rounded-full bg-gray-200 overflow-hidden">
                  <div
                    className="h-full bg-temple-green transition-all duration-300"
                    style={{ width: `${monthlyPercent}%` }}
                  />
                </div>
                <p className="text-[11px] text-apple-muted">
                  Includes OTP verification emails, booking receipts, donation confirmations, and temple notices.
                </p>
              </div>

              {/* Daily OTP Quota */}
              <div className="p-4 rounded-xl bg-gray-50/80 border border-gray-100 space-y-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-medium text-apple-muted">Available OTPs Today (UTC)</span>
                  <span className="text-xs font-semibold text-apple-ink tabular-nums">
                    {emailQuota.daily_otp_sent} OTPs ({emailQuota.daily_emails_sent} total) / {emailQuota.daily_otp_limit}
                  </span>
                </div>
                <p
                  className={`text-3xl font-bold tabular-nums ${
                    emailQuota.daily_otp_remaining <= 10 ? 'text-red-600' : 'text-temple-saffron'
                  }`}
                >
                  {emailQuota.daily_otp_remaining} left
                </p>
                <div className="h-2.5 w-full rounded-full bg-gray-200 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      emailQuota.daily_otp_remaining <= 10 ? 'bg-red-500' : 'bg-temple-saffron'
                    }`}
                    style={{ width: `${dailyPercent}%` }}
                  />
                </div>
                <p className="text-[11px] text-apple-muted">
                  Resets daily at 00:00 UTC. Protects your Resend free daily allowance of 100 emails/day.
                </p>
              </div>
            </div>
          </div>

          {/* Protection Policy Details */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="apple-card p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-apple-muted">
                <Clock size={14} className="text-temple-saffron" aria-hidden="true" />
                <span>Resend Cooldown</span>
              </div>
              <p className="text-lg font-bold text-apple-ink">40 Seconds</p>
              <p className="text-xs text-apple-muted">Minimum wait before the same email can request another OTP.</p>
            </div>

            <div className="apple-card p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-apple-muted">
                <Send size={14} className="text-temple-saffron" aria-hidden="true" />
                <span>Per-Email Daily Cap</span>
              </div>
              <p className="text-lg font-bold text-apple-ink">3 OTPs / Day</p>
              <p className="text-xs text-apple-muted">Prevents repeated sign-up or reset spam against a single address.</p>
            </div>

            <div className="apple-card p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-apple-muted">
                <ShieldCheck size={14} className="text-temple-green" aria-hidden="true" />
                <span>Daily &amp; Monthly Ceiling</span>
              </div>
              <p className="text-lg font-bold text-apple-ink">
                {emailQuota.daily_otp_limit} / Day &bull; {emailQuota.monthly_limit.toLocaleString()} / Mo
              </p>
              <p className="text-xs text-apple-muted">Hard cap on OTPs per UTC day so regular receipts stay unaffected.</p>
            </div>
          </div>
        </>
      ) : null}
    </motion.div>
  )
}
