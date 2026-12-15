import React, { useState, useEffect, useRef } from 'react'
import { supabase } from '../../lib/supabaseClient'
import {
  Search, Loader2, Calendar, Clock, Phone, Mail, Users, CreditCard, X, Eye, CheckCircle2
} from 'lucide-react'
import { toast } from 'sonner'

function formatSevaDate(dateStr) {
  if (!dateStr) return '—'
  const parsed = new Date(`${dateStr}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return dateStr
  return parsed.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function formatBookedAt(ts) {
  if (!ts) return '—'
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return ts
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function StatusBadge({ status }) {
  const s = (status || '').toLowerCase()
  const styles =
    s === 'confirmed'
      ? 'bg-temple-cream text-temple-green border-temple-green/25'
      : s === 'pending_payment'
      ? 'bg-amber-50 text-amber-700 border-amber-200'
      : 'bg-red-50 text-red-600 border-red-200'
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${styles}`}>
      {s.replace('_', ' ').toUpperCase()}
    </span>
  )
}

export default function BookingsManager() {
  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all')
  const [actionLoading, setActionLoading] = useState(null)

  const [selectedBooking, setSelectedBooking] = useState(null)
  const [cancelModal, setCancelModal] = useState({ open: false, booking: null, reason: '' })

  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [phone, setPhone] = useState('')

  const detailDialogRef = useRef(null)
  const closeDetailBtnRef = useRef(null)
  const cancelDialogRef = useRef(null)
  const keepBookingBtnRef = useRef(null)

  useEffect(() => {
    const dialog = detailDialogRef.current
    if (!dialog) return
    if (selectedBooking) {
      if (!dialog.open) {
        dialog.showModal()
        closeDetailBtnRef.current?.focus()
      }
    } else if (dialog.open) {
      dialog.close()
      dialog.returnValue = ''
    }
  }, [selectedBooking])

  useEffect(() => {
    const dialog = cancelDialogRef.current
    if (!dialog) return
    if (cancelModal.open) {
      if (!dialog.open) {
        dialog.showModal()
        keepBookingBtnRef.current?.focus()
      }
    } else if (dialog.open) {
      dialog.close()
      dialog.returnValue = ''
    }
  }, [cancelModal.open])

  const fetchBookings = async () => {
    try {
      setLoading(true)
      const { data: session } = await supabase.auth.getSession()
      const url = new URL(`${import.meta.env.VITE_API_URL}/api/admin/bookings`)
      if (filter !== 'all') url.searchParams.append('status', filter)
      if (startDate && endDate) {
        url.searchParams.append('start_date', startDate)
        url.searchParams.append('end_date', endDate)
      }
      if (phone.trim()) {
        url.searchParams.append('phone', phone.trim())
      }

      const res = await fetch(url.toString(), {
        headers: { Authorization: `Bearer ${session?.session?.access_token}` },
      })
      if (res.status === 401) {
        window.dispatchEvent(new CustomEvent('admin:session-expired'))
        return
      }
      if (!res.ok) throw new Error('Failed to fetch bookings')
      const data = await res.json()
      setBookings(data)
    } catch (e) {
      toast.error(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      fetchBookings()
    }, 450)
    return () => clearTimeout(delayDebounceFn)
  }, [filter, startDate, endDate, phone])

  const handleStatusUpdate = async (id, status, reason = null) => {
    setActionLoading(id)
    try {
      const { data: session } = await supabase.auth.getSession()
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/admin/bookings/${id}/status`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${session?.session?.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status, reason }),
      })
      if (res.status === 401) {
        window.dispatchEvent(new CustomEvent('admin:session-expired'))
        return
      }
      if (!res.ok) throw new Error('Failed to update status')
      toast.success(`Booking ${status}`)
      setCancelModal({ open: false, booking: null, reason: '' })
      if (selectedBooking?.id === id) {
        setSelectedBooking((prev) => (prev ? { ...prev, status, rejection_reason: reason } : null))
      }
      fetchBookings()
    } catch (e) {
      toast.error(e.message)
    } finally {
      setActionLoading(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-apple-ink">Bookings</h2>
          <p className="text-xs text-apple-muted mt-0.5">
            Click any booking row to view full seva slot timings, attending devotees, and payment info.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-apple-muted" size={16} aria-hidden="true" />
            <input
              type="text"
              placeholder="Search mobile number..."
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="apple-input pl-9 py-1.5 text-sm w-48"
            />
          </div>
          <div className="flex items-center gap-2 text-sm bg-white p-1 rounded-lg border border-gray-100 shadow-sm">
            <input
              type="date"
              aria-label="Filter from date"
              className="apple-input py-1.5 border-none bg-transparent"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
            <span className="text-apple-muted">to</span>
            <input
              type="date"
              aria-label="Filter to date"
              className="apple-input py-1.5 border-none bg-transparent"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
          <select
            aria-label="Filter by booking status"
            className="apple-input text-sm py-1.5"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="all">All Statuses</option>
            <option value="confirmed">Confirmed</option>
            <option value="pending_payment">Pending Payment</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      <div className="apple-card overflow-hidden p-0">
        <div
          tabIndex={0}
          role="region"
          aria-label="Temple seva bookings"
          className="overflow-x-auto focus:outline-none"
        >
          <table className="w-full text-left text-sm text-apple-ink">
            <thead className="bg-gray-50 border-b border-gray-100 text-apple-muted text-xs uppercase sticky top-0 z-10">
              <tr>
                <th className="px-4 py-3 font-semibold">Service &amp; Seva Slot</th>
                <th className="px-4 py-3 font-semibold">Devotee &amp; Phone</th>
                <th className="px-4 py-3 font-semibold">Amount &amp; Booked On</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan="5" className="text-center py-10">
                    <Loader2 className="animate-spin mx-auto text-temple-saffron" />
                  </td>
                </tr>
              ) : bookings.length === 0 ? (
                <tr>
                  <td colSpan="5" className="text-center py-10 text-apple-muted">
                    No bookings found.
                  </td>
                </tr>
              ) : (
                bookings.map((b) => {
                  const primaryPersonName = b.persons?.[0]?.full_name || b.user_name || 'Devotee'
                  return (
                    <tr
                      key={b.id}
                      onClick={() => setSelectedBooking(b)}
                      className="hover:bg-amber-50/40 cursor-pointer transition-colors"
                    >
                      {/* Priority 1: Service + Chosen Seva Date + Timing Slot */}
                      <td className="px-4 py-3.5 align-top">
                        <div className="font-bold text-apple-ink text-[15px] leading-snug">
                          {b.service_name}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gray-100 text-apple-ink text-xs font-semibold">
                            <Calendar size={12} className="text-temple-green shrink-0" aria-hidden="true" />
                            <span>{formatSevaDate(b.date)}</span>
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold">
                            <Clock size={12} className="text-temple-saffron shrink-0" aria-hidden="true" />
                            <span>{b.session || '—'}</span>
                          </span>
                        </div>
                      </td>

                      {/* Priority 2: Devotee Name + Mobile Number */}
                      <td className="px-4 py-3.5 align-top">
                        <div className="font-semibold text-apple-ink">{primaryPersonName}</div>
                        <div className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-apple-ink">
                          <Phone size={12} className="text-apple-muted shrink-0" aria-hidden="true" />
                          <span>{b.user_phone || b.persons?.[0]?.phone || '—'}</span>
                        </div>
                        <div className="text-[11px] text-apple-muted mt-0.5">
                          {b.num_persons > 1 ? `${b.num_persons} devotees` : '1 devotee'}
                          {b.user_email ? ` · ${b.user_email}` : ''}
                        </div>
                      </td>

                      {/* Priority 3: Amount, Reference & Payment Timestamp */}
                      <td className="px-4 py-3.5 align-top">
                        <div className="font-bold text-temple-green text-sm tabular-nums">
                          ₹{Number(b.amount_rupees || 0).toLocaleString('en-IN')}
                        </div>
                        <div className="text-[11px] text-apple-muted mt-1">
                          Booked: <span className="font-medium text-apple-ink">{formatBookedAt(b.created_at)}</span>
                        </div>
                        <div className="text-[10px] font-mono text-apple-muted mt-0.5">{b.reference}</div>
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3.5 align-top">
                        <StatusBadge status={b.status} />
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3.5 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-3">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              setSelectedBooking(b)
                            }}
                            className="apple-button-secondary text-xs px-2.5 py-1 inline-flex items-center gap-1"
                          >
                            <Eye size={13} aria-hidden="true" />
                            <span>View</span>
                          </button>
                          {(b.status === 'confirmed' || b.status === 'pending_payment') && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                setCancelModal({ open: true, booking: b, reason: '' })
                              }}
                              disabled={actionLoading === b.id}
                              className="apple-button-secondary text-xs px-2.5 py-1 text-red-600 hover:bg-red-50"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Native Accessible Booking Detail Modal */}
      <dialog
        ref={detailDialogRef}
        closedby="any"
        aria-labelledby="admin-booking-detail-title"
        onCancel={(e) => {
          e.preventDefault()
          setSelectedBooking(null)
        }}
        onClose={() => {
          if (detailDialogRef.current) detailDialogRef.current.returnValue = ''
          if (selectedBooking) setSelectedBooking(null)
        }}
        className="p-0 m-auto bg-transparent max-w-2xl w-[calc(100%-2rem)] rounded-[24px]"
      >
        {selectedBooking && (
          <div className="bg-white rounded-[24px] p-6 space-y-5 shadow-2xl border border-gray-100 max-h-[90dvh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 border-b border-gray-100 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={selectedBooking.status} />
                  <span className="text-xs font-mono text-apple-muted">{selectedBooking.reference}</span>
                </div>
                <h1 id="admin-booking-detail-title" className="text-xl font-bold text-apple-ink mt-1.5">
                  {selectedBooking.service_name}
                </h1>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right">
                  <span className="text-[11px] uppercase tracking-wider text-apple-muted block font-semibold">Amount</span>
                  <span className="text-xl font-bold text-temple-green tabular-nums">
                    ₹{Number(selectedBooking.amount_rupees || 0).toLocaleString('en-IN')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedBooking(null)}
                  aria-label="Close booking details"
                  className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-apple-ink cursor-pointer"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Highlighted Schedule & Slot Box */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200">
                <span className="text-[11px] uppercase tracking-wider font-semibold text-amber-800 block">
                  Seva Date &amp; Timing Slot
                </span>
                <div className="mt-1 flex items-center gap-2 text-sm font-bold text-apple-ink">
                  <Calendar size={15} className="text-temple-green shrink-0" aria-hidden="true" />
                  <span>{formatSevaDate(selectedBooking.date)}</span>
                </div>
                <div className="mt-1 flex items-center gap-2 text-sm font-semibold text-amber-900">
                  <Clock size={15} className="text-temple-saffron shrink-0" aria-hidden="true" />
                  <span>{selectedBooking.session || '—'}</span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200/70">
                <span className="text-[11px] uppercase tracking-wider font-semibold text-apple-muted block">
                  Booking &amp; Slot Reservation Info
                </span>
                <div className="mt-1 text-sm font-semibold text-apple-ink">
                  Booked On: {formatBookedAt(selectedBooking.created_at)}
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-xs text-apple-muted">
                  <Users size={13} aria-hidden="true" />
                  <span>
                    {selectedBooking.num_persons || 1}{' '}
                    {(selectedBooking.num_persons || 1) === 1 ? 'Devotee / Slot' : 'Devotees / Slots'}
                  </span>
                </div>
              </div>
            </div>

            {/* Account Contact Info */}
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-200/70 space-y-2.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-apple-muted">
                Account Contact
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-sm items-start">
                <div className="sm:col-span-4 min-w-0">
                  <span className="text-[11px] text-apple-muted block">Name</span>
                  <span className="font-semibold text-apple-ink block truncate">{selectedBooking.user_name || '—'}</span>
                </div>
                <div className="sm:col-span-3 min-w-0">
                  <span className="text-[11px] text-apple-muted block">Phone Number</span>
                  <span className="font-semibold text-apple-ink inline-flex items-center gap-1 whitespace-nowrap">
                    <Phone size={13} className="text-temple-green shrink-0" aria-hidden="true" />
                    <span>{selectedBooking.user_phone || '—'}</span>
                  </span>
                </div>
                <div className="sm:col-span-5 min-w-0">
                  <span className="text-[11px] text-apple-muted block">Email Address</span>
                  <span className="font-medium text-apple-ink flex items-center gap-1.5 min-w-0">
                    <Mail size={13} className="text-temple-saffron shrink-0" aria-hidden="true" />
                    <span className="truncate" title={selectedBooking.user_email || ''}>
                      {selectedBooking.user_email || '—'}
                    </span>
                  </span>
                </div>
              </div>
            </div>

            {/* Attending Devotees */}
            {Array.isArray(selectedBooking.persons) && selectedBooking.persons.length > 0 && (
              <div className="space-y-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-apple-muted">
                  Attending Devotees ({selectedBooking.persons.length})
                </h2>
                <div className="divide-y divide-gray-100 border border-gray-200/70 rounded-xl overflow-hidden">
                  {selectedBooking.persons.map((p, idx) => (
                    <div key={idx} className="p-3 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-bold text-apple-ink text-sm">{p.full_name}</span>
                        <span className="text-apple-muted ml-2">
                          {p.age ? `Age ${p.age}` : ''}
                          {p.relation ? ` · ${p.relation}` : ''}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-apple-muted">
                        {p.phone && (
                          <span className="inline-flex items-center gap-1 font-medium text-apple-ink">
                            <Phone size={12} aria-hidden="true" />
                            {p.phone}
                          </span>
                        )}
                        {p.email && (
                          <span className="inline-flex items-center gap-1">
                            <Mail size={12} aria-hidden="true" />
                            {p.email}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Payment Details */}
            <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200/70 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-apple-muted">
                <CreditCard size={14} className="text-temple-green" aria-hidden="true" />
                <span>
                  Order ID: <strong className="font-mono text-apple-ink">{selectedBooking.razorpay_order_id || '—'}</strong>
                </span>
              </div>
              <div className="text-apple-muted">
                Payment ID: <strong className="font-mono text-apple-ink">{selectedBooking.razorpay_payment_id || '—'}</strong>
              </div>
            </div>

            {selectedBooking.rejection_reason && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                <strong>Cancellation Reason:</strong> {selectedBooking.rejection_reason}
              </div>
            )}

            <div className="flex items-center justify-between gap-4 pt-3 border-t border-gray-100">
              <div>
                {(selectedBooking.status === 'confirmed' || selectedBooking.status === 'pending_payment') && (
                  <button
                    type="button"
                    onClick={() => setCancelModal({ open: true, booking: selectedBooking, reason: '' })}
                    className="apple-button-secondary py-2 px-4 text-xs text-red-600 hover:bg-red-50 border border-red-200"
                  >
                    Cancel Booking
                  </button>
                )}
              </div>
              <button
                ref={closeDetailBtnRef}
                type="button"
                onClick={() => setSelectedBooking(null)}
                className="apple-button py-2 px-5 text-xs inline-flex items-center gap-1.5 shrink-0"
              >
                <CheckCircle2 size={14} aria-hidden="true" />
                <span>Close</span>
              </button>
            </div>
          </div>
        )}
      </dialog>

      {/* Native Accessible Cancellation Confirmation Dialog */}
      <dialog
        ref={cancelDialogRef}
        closedby="closerequest"
        aria-labelledby="cancel-booking-title"
        aria-describedby="cancel-booking-desc"
        onCancel={(e) => {
          e.preventDefault()
          setCancelModal({ open: false, booking: null, reason: '' })
        }}
        onClose={() => {
          if (cancelDialogRef.current) cancelDialogRef.current.returnValue = ''
          if (cancelModal.open) setCancelModal({ open: false, booking: null, reason: '' })
        }}
        className="p-0 m-auto bg-transparent max-w-md w-[calc(100%-2rem)] rounded-2xl"
      >
        <div className="bg-white rounded-2xl p-6 w-full shadow-2xl border border-gray-100 space-y-4">
          <div className="space-y-1.5">
            <h1 id="cancel-booking-title" className="text-lg font-bold text-apple-ink">
              Are you sure you want to cancel this booking?
            </h1>
            <p id="cancel-booking-desc" className="text-xs sm:text-sm text-apple-muted leading-relaxed">
              This will release the reserved slot{cancelModal.booking ? ` for ${cancelModal.booking.service_name} (${formatSevaDate(cancelModal.booking.date)} • ${cancelModal.booking.session})` : ''} and email the devotee a cancellation notice. This cannot be undone.
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="admin-cancel-reason" className="text-xs font-semibold text-apple-ink block">
              Cancellation Reason (optional)
            </label>
            <textarea
              id="admin-cancel-reason"
              className="apple-input w-full text-sm"
              rows={3}
              placeholder="e.g. Temple is closed due to unforeseen circumstances."
              value={cancelModal.reason}
              onChange={(e) => setCancelModal((prev) => ({ ...prev, reason: e.target.value }))}
            />
          </div>

          <div className="flex items-center justify-between gap-4 pt-2 border-t border-gray-100">
            <button
              type="button"
              disabled={actionLoading === cancelModal.booking?.id}
              onClick={() => handleStatusUpdate(cancelModal.booking?.id, 'cancelled', cancelModal.reason)}
              className="apple-button bg-red-600 hover:bg-red-700 text-white py-2 px-4 text-xs font-semibold disabled:opacity-60 cursor-pointer"
            >
              {actionLoading === cancelModal.booking?.id ? 'Cancelling...' : 'Yes, Cancel Booking'}
            </button>
            <button
              ref={keepBookingBtnRef}
              type="button"
              onClick={() => setCancelModal({ open: false, booking: null, reason: '' })}
              className="apple-button-secondary py-2 px-4 text-xs font-semibold cursor-pointer"
            >
              Keep Booking
            </button>
          </div>
        </div>
      </dialog>
    </div>
  )
}
