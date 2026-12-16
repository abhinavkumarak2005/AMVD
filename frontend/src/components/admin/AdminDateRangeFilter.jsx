import React from 'react'
import { Calendar, X } from 'lucide-react'

export const DATE_RANGE_PRESETS = [
  { value: 'all', label: 'All Time' },
  { value: 'last_2_days', label: 'Last 2 Days' },
  { value: 'last_3_days', label: 'Last 3 Days' },
  { value: 'last_week', label: 'Last Week' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'last_2_months', label: 'Last 2 Months' },
  { value: 'last_3_months', label: 'Last 3 Months' },
  { value: 'last_6_months', label: 'Last 6 Months' },
  { value: 'custom', label: 'Custom Date' },
]

export const INITIAL_DATE_RANGE = {
  preset: 'all',
  startDate: '',
  endDate: '',
}

export function getIstTodayYmd() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function parseYmd(ymd) {
  const [y, m, d] = ymd.split('-').map(Number)
  return { y, m, d }
}

function formatYmdFromUtcDate(dt) {
  const y = dt.getUTCFullYear()
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0')
  const d = String(dt.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function subtractDaysYmd(ymd, days) {
  const { y, m, d } = parseYmd(ymd)
  return formatYmdFromUtcDate(new Date(Date.UTC(y, m - 1, d - days)))
}

function subtractMonthsYmd(ymd, months) {
  const { y, m, d } = parseYmd(ymd)
  const targetFirst = new Date(Date.UTC(y, m - 1 - months, 1))
  const lastDay = new Date(
    Date.UTC(targetFirst.getUTCFullYear(), targetFirst.getUTCMonth() + 1, 0)
  ).getUTCDate()
  return formatYmdFromUtcDate(
    new Date(
      Date.UTC(targetFirst.getUTCFullYear(), targetFirst.getUTCMonth(), Math.min(d, lastDay))
    )
  )
}

export function getDateRangeForPreset(preset) {
  if (!preset || preset === 'all') {
    return { preset: 'all', startDate: '', endDate: '' }
  }
  if (preset === 'custom') {
    return { preset: 'custom', startDate: '', endDate: '' }
  }

  const today = getIstTodayYmd()
  const startByPreset = {
    last_2_days: subtractDaysYmd(today, 1),
    last_3_days: subtractDaysYmd(today, 2),
    last_week: subtractDaysYmd(today, 6),
    last_month: subtractMonthsYmd(today, 1),
    last_2_months: subtractMonthsYmd(today, 2),
    last_3_months: subtractMonthsYmd(today, 3),
    last_6_months: subtractMonthsYmd(today, 6),
  }

  return {
    preset,
    startDate: startByPreset[preset] || '',
    endDate: today,
  }
}

export function getDateRangeLabel(range) {
  if (!range || range.preset === 'all') return 'All Time'
  if (range.preset === 'custom') {
    if (range.startDate && range.endDate) return `${range.startDate} to ${range.endDate}`
    if (range.startDate) return `From ${range.startDate}`
    if (range.endDate) return `Up to ${range.endDate}`
    return 'Custom Date'
  }
  const match = DATE_RANGE_PRESETS.find((p) => p.value === range.preset)
  return match ? match.label : 'Filtered'
}

export default function AdminDateRangeFilter({
  value = INITIAL_DATE_RANGE,
  onChange,
  ariaLabel = 'Filter records by time period',
  className = '',
}) {
  const preset = value?.preset || 'all'
  const startDate = value?.startDate || ''
  const endDate = value?.endDate || ''

  const handlePresetChange = (e) => {
    const nextPreset = e.target.value
    onChange(getDateRangeForPreset(nextPreset))
  }

  const handleStartChange = (nextStart) => {
    const adjustedEnd = endDate && nextStart && nextStart > endDate ? nextStart : endDate
    onChange({ preset: 'custom', startDate: nextStart, endDate: adjustedEnd })
  }

  const handleEndChange = (nextEnd) => {
    const adjustedStart = startDate && nextEnd && nextEnd < startDate ? nextEnd : startDate
    onChange({ preset: 'custom', startDate: adjustedStart, endDate: nextEnd })
  }

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      <div className="inline-flex items-center bg-white border border-gray-200 rounded-xl shadow-xs px-2.5 py-1.5 gap-2">
        <Calendar size={14} className="text-temple-saffron shrink-0" aria-hidden="true" />
        <select
          aria-label={ariaLabel}
          value={preset}
          onChange={handlePresetChange}
          className="bg-transparent text-sm font-medium text-apple-ink pr-1 focus:outline-none cursor-pointer"
        >
          {DATE_RANGE_PRESETS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {preset === 'custom' && (
        <div className="flex flex-wrap items-center gap-2 bg-white px-2.5 py-1 rounded-xl border border-gray-200 shadow-xs text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-apple-muted font-medium">From</span>
            <input
              type="date"
              aria-label="Custom range from date"
              value={startDate}
              max={endDate || undefined}
              onChange={(e) => handleStartChange(e.target.value)}
              className="bg-transparent text-sm text-apple-ink py-0.5 focus:outline-none"
            />
          </div>
          <span className="text-apple-muted">to</span>
          <div className="flex items-center gap-1.5">
            <span className="text-apple-muted font-medium">To</span>
            <input
              type="date"
              aria-label="Custom range to date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => handleEndChange(e.target.value)}
              className="bg-transparent text-sm text-apple-ink py-0.5 focus:outline-none"
            />
          </div>
          {(startDate || endDate) && (
            <button
              type="button"
              onClick={() => onChange(INITIAL_DATE_RANGE)}
              title="Reset to All Time"
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
            >
              <X size={12} aria-hidden="true" />
              <span>All Time</span>
            </button>
          )}
        </div>
      )}
    </div>
  )
}
