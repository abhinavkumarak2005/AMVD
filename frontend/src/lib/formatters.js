/**
 * Shared formatting and validation helpers across public temple pages.
 */

export function formatCategory(category, fallback = 'Pooja') {
  const raw = (category || fallback).trim()
  if (!raw) return fallback
  return raw
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ')
}

export function formatSevaDescription(category, priceRupees) {
  const cleanCat = formatCategory(category, 'Sacred')
  const article = /^[aeiou]/i.test(cleanCat) ? 'an' : 'a'
  const formattedPrice = Number(priceRupees || 0).toLocaleString('en-IN')
  return `Book ${article} ${cleanCat} seva. Seva amount: ₹${formattedPrice}.`
}

export function formatAdvanceDays(days) {
  const count = Number(days) || 1
  return `${count} ${count === 1 ? 'day' : 'days'} ahead`
}

import { COUNTRY_PHONE_RULES } from './countryCodes.js'

export { COUNTRY_PHONE_RULES }

const PRIMARY_ISO_BY_DIAL_CODE = {
  '+1': 'US',
  '+7': 'RU',
  '+44': 'GB',
  '+61': 'AU',
  '+64': 'NZ',
  '+91': 'IN',
  '+212': 'MA',
  '+262': 'RE',
  '+358': 'FI',
  '+590': 'GP',
  '+599': 'CW',
}

export function getPhoneRule(isoOrCode) {
  if (!isoOrCode) return COUNTRY_PHONE_RULES[0]
  const byIso = COUNTRY_PHONE_RULES.find((c) => c.iso === isoOrCode)
  if (byIso) return byIso
  const preferredIso = PRIMARY_ISO_BY_DIAL_CODE[isoOrCode]
  if (preferredIso) {
    const preferred = COUNTRY_PHONE_RULES.find((c) => c.iso === preferredIso)
    if (preferred) return preferred
  }
  return COUNTRY_PHONE_RULES.find((c) => c.code === isoOrCode) || COUNTRY_PHONE_RULES[0]
}

export function validatePhoneForCountry(isoOrCode, phoneValue) {
  const digits = (phoneValue || '').trim()
  if (!digits) return 'Mobile number is required'
  if (!/^\d+$/.test(digits)) return 'Mobile number must contain digits only'

  const rule = getPhoneRule(isoOrCode)
  if (digits.length < rule.minDigits || digits.length > rule.maxDigits) {
    if (rule.minDigits === rule.maxDigits) {
      return `Mobile number for ${rule.iso} (${rule.code}) must be ${rule.minDigits} digits`
    }
    return `Mobile number for ${rule.iso} (${rule.code}) must be ${rule.minDigits}–${rule.maxDigits} digits`
  }
  return null
}

export function parsePhoneWithCountry(rawPhone) {
  const trimmed = (rawPhone || '').trim()
  if (!trimmed) return { countryIso: 'IN', countryCode: '+91', phone: '' }

  // Match longest dial code first (+971 before +1, etc.), preferring primary country per shared dial code
  const uniqueCodes = [...new Set(COUNTRY_PHONE_RULES.map((c) => c.code))].sort(
    (a, b) => b.length - a.length
  )
  for (const code of uniqueCodes) {
    if (trimmed.startsWith(code)) {
      const rule = getPhoneRule(code)
      const restDigits = trimmed.slice(code.length).replace(/\D/g, '').slice(0, rule.maxDigits)
      return { countryIso: rule.iso, countryCode: rule.code, phone: restDigits }
    }
  }

  const digits = trimmed.replace(/\D/g, '')
  if (digits.length === 12 && digits.startsWith('91')) {
    return { countryIso: 'IN', countryCode: '+91', phone: digits.slice(2) }
  }
  return { countryIso: 'IN', countryCode: '+91', phone: digits.slice(0, 10) }
}

export function formatPhoneForStorage(countryCode, phoneDigits) {
  const code = countryCode || '+91'
  const digits = (phoneDigits || '').replace(/\D/g, '')
  if (!digits) return ''
  return code === '+91' ? digits : `${code} ${digits}`
}
