import React, { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Eye, EyeOff, Loader2, CheckCircle2, AlertCircle, ArrowLeft, Clock, RotateCcw } from 'lucide-react'
import { useAuthStore } from '../../store'
import { supabase } from '../../lib/supabaseClient'
import { toast } from 'sonner'
import logoGold from '../../assets/logo-gold.png'
import { COUNTRY_PHONE_RULES, getPhoneRule, validatePhoneForCountry } from '../../lib/formatters'

const API_BASE = import.meta.env.VITE_API_URL || ''

function extractApiError(data, fallback) {
  const detail = data?.detail
  if (!detail) return { message: fallback }
  if (typeof detail === 'string') return { message: detail }
  if (Array.isArray(detail)) {
    return { message: detail.map((d) => d.msg || String(d)).join(', ') }
  }
  if (typeof detail === 'object') {
    return {
      code: detail.code,
      message: detail.message || fallback,
      retry_after: detail.retry_after,
      remaining_email_otps: detail.remaining_email_otps,
    }
  }
  return { message: fallback }
}

function validateStrongPassword(password) {
  if (!password || password.includes(' ')) {
    return 'Password cannot contain any spaces'
  }
  if (password.length < 8) {
    return 'Password must be at least 8 characters'
  }
  const hasLetter = /[a-zA-Z]/.test(password)
  const hasNumber = /[0-9]/.test(password)
  const hasSpecial = /[^a-zA-Z0-9]/.test(password)
  if (!hasLetter || !hasNumber || !hasSpecial) {
    return 'Password must include alphabets, numbers, and special characters'
  }
  return null
}

export default function AuthModal() {
  const { authModalOpen, authModalMode, closeAuthModal } = useAuthStore()
  const [mode, setMode] = useState('login') // 'login' | 'signup' | 'otp' | 'forgot_password' | 'forgot_password_otp'
  const [otpPurpose, setOtpPurpose] = useState('signup') // 'signup' | 'confirm'
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)
  const [showPass, setShowPass] = useState(false)
  const [showConfirmPass, setShowConfirmPass] = useState(false)
  const [otp, setOtp] = useState('')
  const [newPassword, setNewPassword] = useState('')

  // OTP Quota & Rate-Limit UI State
  const [cooldownSeconds, setCooldownSeconds] = useState(0)
  const [remainingEmailOtps, setRemainingEmailOtps] = useState(null)
  const [dailyLimit, setDailyLimit] = useState(100)
  const [dailyLimitReached, setDailyLimitReached] = useState(false)
  const [otpBanner, setOtpBanner] = useState(null)

  // Form State
  const [countryIso, setCountryIso] = useState('IN')
  const [form, setForm] = useState({ fullName: '', age: '', phone: '', email: '', password: '', confirmPassword: '' })

  // Validation & Instant Checks State
  const [errors, setErrors] = useState({})
  const [phoneCheckStatus, setPhoneCheckStatus] = useState(null) // null | 'checking' | 'available' | 'exists' | 'invalid'
  const [phoneCheckMsg, setPhoneCheckMsg] = useState('')
  const [emailCheckStatus, setEmailCheckStatus] = useState(null) // null | 'checking' | 'available' | 'exists' | 'invalid'
  const [emailCheckMsg, setEmailCheckMsg] = useState('')

  const panelRef = useRef(null)
  const previousFocusRef = useRef(null)
  const phoneRule = getPhoneRule(countryIso)
  const countryCode = phoneRule.code

  const refreshQuotaStatus = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/auth/otp-quota-status`)
      if (res.ok) {
        const data = await res.json()
        if (typeof data.daily_limit === 'number') {
          setDailyLimit(data.daily_limit)
        }
        setDailyLimitReached(Boolean(data.daily_limit_reached))
      }
    } catch {}
  }

  // Sync mode from store and check daily OTP quota status
  useEffect(() => {
    if (authModalOpen) {
      setMode(authModalMode)
      setOtpPurpose('signup')
      setShowPass(false)
      setShowConfirmPass(false)
      setOtp('')
      setNewPassword('')
      setErrors({})
      setOtpBanner(null)
      setCooldownSeconds(0)
      setRemainingEmailOtps(null)
      setPhoneCheckStatus(null)
      setPhoneCheckMsg('')
      setEmailCheckStatus(null)
      setEmailCheckMsg('')
      refreshQuotaStatus()
    }
  }, [authModalOpen, authModalMode])

  // Live 1-second cooldown countdown timer
  useEffect(() => {
    if (cooldownSeconds <= 0) return
    const timer = setInterval(() => {
      setCooldownSeconds((s) => (s > 1 ? s - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [cooldownSeconds])

  // Manage focus, Escape key, and background inertness while modal is open
  useEffect(() => {
    if (!authModalOpen) return

    previousFocusRef.current = document.activeElement
    const backgroundRegions = Array.from(
      document.querySelectorAll('header, main, footer, aside')
    )
    backgroundRegions.forEach((el) => {
      el.inert = true
    })

    const focusTimer = requestAnimationFrame(() => {
      panelRef.current?.focus()
    })

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        closeAuthModal()
      }
    }
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      cancelAnimationFrame(focusTimer)
      document.removeEventListener('keydown', handleKeyDown)
      backgroundRegions.forEach((el) => {
        el.inert = false
      })
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus()
      }
    }
  }, [authModalOpen, closeAuthModal])

  // Instant Mobile Number Validation
  const handleInstantPhoneCheck = async () => {
    const phoneErr = validatePhoneForCountry(countryIso, form.phone)
    if (phoneErr) {
      setPhoneCheckStatus('invalid')
      setPhoneCheckMsg(phoneErr)
      return
    }

    const fullPhone = `${countryCode} ${form.phone.trim()}`
    setPhoneCheckStatus('checking')
    setPhoneCheckMsg('Checking availability...')
    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/admin/users/check-phone?phone=${encodeURIComponent(fullPhone)}&country_code=${encodeURIComponent(countryCode)}`
      )
      if (res.ok) {
        const data = await res.json()
        if (data.available) {
          setPhoneCheckStatus('available')
          setPhoneCheckMsg('Mobile number is available!')
        } else {
          setPhoneCheckStatus('exists')
          setPhoneCheckMsg('Mobile number already registered. Please log in.')
        }
      } else {
        setPhoneCheckStatus(null)
        setPhoneCheckMsg('')
      }
    } catch (e) {
      setPhoneCheckStatus(null)
      setPhoneCheckMsg('')
    }
  }

  // Instant Email Validation
  const handleInstantEmailCheck = async () => {
    const email = form.email.trim()
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/
    if (!email || !emailRegex.test(email)) {
      setEmailCheckStatus('invalid')
      setEmailCheckMsg('Please enter a valid email address first.')
      return
    }

    setEmailCheckStatus('checking')
    setEmailCheckMsg('Checking availability...')
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/admin/users/check-email?email=${encodeURIComponent(email)}`)
      if (res.ok) {
        const data = await res.json()
        if (data.available) {
          setEmailCheckStatus('available')
          setEmailCheckMsg('Email is available!')
        } else {
          setEmailCheckStatus('exists')
          setEmailCheckMsg('Email already registered. Please log in.')
        }
      } else {
        setEmailCheckStatus(null)
      }
    } catch (e) {
      setEmailCheckStatus(null)
    }
  }

  // Country-aware Form Validation
  const validateForm = () => {
    const errs = {}

    const nameRegex = /^[A-Za-z]+([ .][A-Za-z]+)*\.?$/
    if (!form.fullName.trim()) {
      errs.fullName = 'Full Name is required'
    } else if (!nameRegex.test(form.fullName.trim())) {
      errs.fullName = 'Name can only contain alphabets, single spaces, and dot (.)'
    }

    const rawAge = String(form.age ?? '').trim()
    const ageNum = Number(rawAge)
    if (!rawAge) {
      errs.age = 'Age is required'
    } else if (!Number.isInteger(ageNum) || ageNum < 1 || ageNum > 110) {
      errs.age = 'Age must be between 1 and 110'
    }

    const phoneError = validatePhoneForCountry(countryIso, form.phone)
    if (phoneError) {
      errs.phone = phoneError
    }

    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/
    if (!form.email.trim()) {
      errs.email = 'Email address is required'
    } else if (!emailRegex.test(form.email.trim())) {
      errs.email = 'Invalid email address format'
    }

    if (form.password.includes(' ')) {
      errs.password = 'Password cannot contain any spaces'
    } else if (form.password.length < 8) {
      errs.password = 'Password must be at least 8 characters'
    } else {
      const hasLetter = /[a-zA-Z]/.test(form.password)
      const hasNumber = /[0-9]/.test(form.password)
      const hasSpecial = /[^a-zA-Z0-9]/.test(form.password)
      if (!hasLetter || !hasNumber || !hasSpecial) {
        errs.password = 'Password must include alphabets, numbers, and special characters'
      }
    }

    if (!form.confirmPassword) {
      errs.confirmPassword = 'Please confirm your password'
    } else if (form.confirmPassword !== form.password) {
      errs.confirmPassword = 'Passwords do not match'
    }

    setErrors(errs)
    return Object.keys(errs).length === 0
  }

  const applyOtpErrorState = (parsed) => {
    if (parsed.code === 'DAILY_OTP_LIMIT_REACHED') {
      setDailyLimitReached(true)
      setOtpBanner({ type: 'error', message: parsed.message })
    } else if (parsed.code === 'OTP_COOLDOWN' && parsed.retry_after) {
      setCooldownSeconds(Number(parsed.retry_after))
      setOtpBanner({ type: 'warning', message: parsed.message })
    } else if (parsed.code === 'EMAIL_OTP_LIMIT_REACHED') {
      setRemainingEmailOtps(0)
      setOtpBanner({ type: 'error', message: parsed.message })
    } else if (parsed.message) {
      setOtpBanner({ type: 'error', message: parsed.message })
    }
  }

  const handleSignUp = async (e) => {
    e.preventDefault()
    if (dailyLimitReached) {
      const msg = `Today's OTP limit (${dailyLimit}) is over. Please sign in or try again tomorrow.`
      setOtpBanner({ type: 'error', message: msg })
      return toast.error(msg)
    }
    if (!validateForm()) {
      toast.error('Please fix the validation errors on screen')
      return
    }

    setLoading(true)
    setOtpBanner(null)
    const fullPhoneNumber = `${countryCode} ${form.phone.trim()}`
    try {
      const parsedAge = parseInt(form.age, 10)
      const res = await fetch(`${API_BASE}/api/auth/signup/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: form.fullName.trim(),
          age: parsedAge,
          phone: fullPhoneNumber,
          country_code: countryCode,
          country_iso: countryIso,
          email: form.email.trim(),
          password: form.password,
        }),
      })

      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const parsed = extractApiError(data, 'Sign up failed')
        applyOtpErrorState(parsed)
        if (parsed.message.toLowerCase().includes('email already')) {
          setErrors((prev) => ({ ...prev, email: 'Email already registered. Please log in.' }))
        }
        if (parsed.message.toLowerCase().includes('mobile number already')) {
          setErrors((prev) => ({ ...prev, phone: 'Mobile number already registered. Please log in.' }))
        }
        throw new Error(parsed.message)
      }

      setCooldownSeconds(Number(data.cooldown_seconds || 40))
      if (typeof data.remaining_email_otps === 'number') {
        setRemainingEmailOtps(data.remaining_email_otps)
      }
      setOtpPurpose('signup')
      setOtp('')
      toast.success('Verification OTP sent to your email!')
      setMode('otp')
    } catch (err) {
      toast.error(err.message || 'Sign up failed')
    } finally {
      setLoading(false)
    }
  }

  const handleVerifyOtp = async (e) => {
    e.preventDefault()
    if (otp.trim().length !== 6) {
      return toast.error('Please enter the 6-digit verification code.')
    }
    setLoading(true)
    setOtpBanner(null)
    try {
      const endpoint =
        otpPurpose === 'confirm'
          ? `${API_BASE}/api/auth/confirm/verify-otp`
          : `${API_BASE}/api/auth/signup/verify-otp`
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: form.email.trim(),
          otp: otp.trim(),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const parsed = extractApiError(data, 'Verification failed. Please re-check the OTP.')
        throw new Error(parsed.message)
      }

      const { error: loginErr } = await supabase.auth.signInWithPassword({
        email: form.email.trim(),
        password: form.password,
      })
      if (loginErr) throw loginErr

      toast.success('Email verified successfully! Welcome to the temple community.')
      closeAuthModal()
    } catch (err) {
      setOtpBanner({ type: 'error', message: err.message || 'Verification failed.' })
      toast.error(err.message || 'Verification failed. Please re-check the OTP.')
    } finally {
      setLoading(false)
    }
  }

  const handleLogin = async (e) => {
    e.preventDefault()
    setLoading(true)
    setOtpBanner(null)
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: form.email.trim(),
        password: form.password,
      })

      if (error) {
        if (error.message.toLowerCase().includes('email not confirmed')) {
          const confirmRes = await fetch(`${API_BASE}/api/auth/confirm/request-otp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: form.email.trim() }),
          })
          const confirmData = await confirmRes.json().catch(() => ({}))
          if (!confirmRes.ok) {
            const parsed = extractApiError(confirmData, 'Unable to send confirmation OTP.')
            applyOtpErrorState(parsed)
            throw new Error(parsed.message)
          }
          setCooldownSeconds(Number(confirmData.cooldown_seconds || 40))
          if (typeof confirmData.remaining_email_otps === 'number') {
            setRemainingEmailOtps(confirmData.remaining_email_otps)
          }
          setOtpPurpose('confirm')
          setOtp('')
          toast.info('Account unverified. We sent a 6-digit OTP to your email!')
          setMode('otp')
          return
        }
        throw error
      }
      toast.success('Welcome back!')
      closeAuthModal()
    } catch (err) {
      toast.error(err.message || 'Login failed. Please check your credentials.')
    } finally {
      setLoading(false)
    }
  }

  const handleForgotPassword = async (e) => {
    e.preventDefault()
    if (dailyLimitReached) {
      const msg = `Today's OTP limit (${dailyLimit}) is over. Please try again tomorrow.`
      setOtpBanner({ type: 'error', message: msg })
      return toast.error(msg)
    }
    const email = form.email.trim()
    if (!email) {
      toast.error('Please enter your registered email address')
      return
    }
    setLoading(true)
    setOtpBanner(null)
    try {
      const res = await fetch(`${API_BASE}/api/auth/forgot-password/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const parsed = extractApiError(data, 'Failed to send reset OTP')
        applyOtpErrorState(parsed)
        throw new Error(parsed.message)
      }
      setCooldownSeconds(Number(data.cooldown_seconds || 40))
      if (typeof data.remaining_email_otps === 'number') {
        setRemainingEmailOtps(data.remaining_email_otps)
      }
      setOtp('')
      setNewPassword('')
      toast.success('Password reset OTP sent! Please check your email.')
      setMode('forgot_password_otp')
    } catch (err) {
      toast.error(err.message || 'Failed to send password reset OTP')
    } finally {
      setLoading(false)
    }
  }

  const handleVerifyResetPassword = async (e) => {
    e.preventDefault()
    if (otp.trim().length !== 6) {
      return toast.error('Please enter the 6-digit verification code.')
    }
    const pwErr = validateStrongPassword(newPassword)
    if (pwErr) {
      setErrors((prev) => ({ ...prev, newPassword: pwErr }))
      return toast.error(pwErr)
    }
    setLoading(true)
    setOtpBanner(null)
    try {
      const res = await fetch(`${API_BASE}/api/auth/forgot-password/verify-reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: form.email.trim(),
          otp: otp.trim(),
          new_password: newPassword,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const parsed = extractApiError(data, 'Failed to reset password')
        throw new Error(parsed.message)
      }
      toast.success('Password updated! Please log in with your new password.')
      setOtp('')
      setNewPassword('')
      setOtpBanner(null)
      setMode('login')
    } catch (err) {
      setOtpBanner({ type: 'error', message: err.message || 'Password reset failed.' })
      toast.error(err.message || 'Password reset failed.')
    } finally {
      setLoading(false)
    }
  }

  const handleResendOtp = async (purposeOverride) => {
    if (cooldownSeconds > 0 || remainingEmailOtps === 0 || dailyLimitReached) return
    setResending(true)
    setOtpBanner(null)
    try {
      const res = await fetch(`${API_BASE}/api/auth/resend-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: form.email.trim(),
          purpose: purposeOverride,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const parsed = extractApiError(data, 'Failed to resend OTP')
        applyOtpErrorState(parsed)
        throw new Error(parsed.message)
      }
      setCooldownSeconds(Number(data.cooldown_seconds || 40))
      if (typeof data.remaining_email_otps === 'number') {
        setRemainingEmailOtps(data.remaining_email_otps)
      }
      setOtpBanner({ type: 'info', message: 'A fresh verification OTP has been sent to your email.' })
      toast.success('Fresh OTP sent to your email!')
    } catch (err) {
      toast.error(err.message || 'Could not resend OTP.')
    } finally {
      setResending(false)
    }
  }

  return (
    <AnimatePresence>
      {authModalOpen && (
        <motion.div
          className="modal-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={(e) => { if (e.target === e.currentTarget) closeAuthModal() }}
        >
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-modal-title"
            tabIndex={-1}
            className="modal-panel focus:outline-none"
            initial={{ opacity: 0, scale: 0.93, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.93, y: 20 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          >
            {/* Header */}
            <div className="relative bg-gradient-to-br from-[#FAF0E1] to-[#F4E3CB] p-6 pb-4">
              <button
                type="button"
                onClick={closeAuthModal}
                aria-label="Close authentication modal"
                className="absolute top-4 right-4 w-8 h-8 rounded-full bg-black/10 hover:bg-black/20 flex items-center justify-center transition-colors text-temple-brown"
              >
                <X size={15} aria-hidden="true" />
              </button>
              <div className="w-12 h-12 rounded-xl bg-temple-cream border border-temple-gold/40 flex items-center justify-center mb-3 p-1">
                <img src={logoGold} alt="Temple Logo" className="w-full h-full object-contain" />
              </div>
              <h1 id="auth-modal-title" className="font-serif text-2xl font-bold text-temple-brown">
                {mode === 'otp'
                  ? 'Verify Your Email'
                  : mode === 'forgot_password_otp'
                  ? 'Enter Reset OTP'
                  : mode === 'signup'
                  ? 'Join the Devotee Community'
                  : mode === 'forgot_password'
                  ? 'Reset Your Password'
                  : 'Welcome Back'}
              </h1>
              <p className="text-xs text-temple-tan mt-1">
                {mode === 'otp'
                  ? 'Enter the 6-digit verification code sent to your email'
                  : mode === 'forgot_password_otp'
                  ? 'Enter the 6-digit OTP and choose a new password'
                  : mode === 'signup'
                  ? 'Create your account to book services and donate'
                  : mode === 'forgot_password'
                  ? 'Enter your registered email address to receive a 6-digit reset OTP'
                  : 'Log in to book services and make offerings'}
              </p>

              {mode !== 'otp' && mode !== 'forgot_password' && mode !== 'forgot_password_otp' && (
                <div className="flex mt-4 bg-black/5 rounded-xl p-1" role="tablist" aria-label="Authentication mode">
                  {['login', 'signup'].map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="tab"
                      aria-selected={mode === m}
                      onClick={() => { setMode(m); setErrors({}); setOtpBanner(null) }}
                      className={`flex-1 py-1.5 rounded-lg text-sm font-semibold transition-all duration-200 ${
                        mode === m ? 'bg-white shadow-sm text-temple-brown' : 'text-temple-tan hover:text-temple-brown'
                      }`}
                    >
                      {m === 'login' ? 'Log In' : 'Sign Up'}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Body */}
            <div className="p-6 space-y-4">
              {dailyLimitReached && mode !== 'login' && (
                <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
                  <AlertCircle size={15} className="shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
                  <div>
                    <p className="font-bold">Daily OTP Limit Reached ({dailyLimit} / Day)</p>
                    <p className="mt-0.5 leading-relaxed">
                      Today&apos;s OTP limit is over. Please{' '}
                      {mode === 'signup' ? 'sign in with an existing account or ' : ''}try again tomorrow.
                    </p>
                  </div>
                </div>
              )}

              {otpBanner && !(dailyLimitReached && otpBanner.message?.includes(String(dailyLimit))) && (
                <div
                  role="status"
                  className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                    otpBanner.type === 'error'
                      ? 'bg-red-50 border-red-200 text-red-800'
                      : otpBanner.type === 'warning'
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-green-50 border-green-200 text-green-800'
                  }`}
                >
                  <AlertCircle size={14} className="shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{otpBanner.message}</span>
                </div>
              )}

              {mode === 'otp' ? (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <div className="text-center py-1">
                    <p className="text-sm text-apple-muted mb-4">
                      Code sent to <strong className="text-apple-ink">{form.email}</strong>
                    </p>
                    <div className="space-y-1">
                      <label htmlFor="auth-otp-code" className="text-xs font-semibold text-temple-brown text-left block">
                        6-Digit Code
                      </label>
                      <input
                        id="auth-otp-code"
                        name="otp"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        placeholder="000000"
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                        required
                        className="w-full px-3 py-3 rounded-xl border border-temple-gold/50 bg-white text-xl text-center tracking-[0.5em] font-mono focus:ring-2 focus:ring-temple-saffron/30 focus:border-temple-saffron transition"
                      />
                    </div>
                  </div>
                  <SubmitBtn loading={loading} label="Verify & Continue" />
                  <div className="text-center mt-2 space-y-2.5">
                    <div className="flex flex-col items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleResendOtp(otpPurpose)}
                        disabled={resending || loading || cooldownSeconds > 0 || remainingEmailOtps === 0 || dailyLimitReached}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-temple-saffron hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer"
                      >
                        {cooldownSeconds > 0 ? (
                          <>
                            <Clock size={12} aria-hidden="true" />
                            <span>Resend OTP in {cooldownSeconds}s</span>
                          </>
                        ) : remainingEmailOtps === 0 ? (
                          <span>Maximum 3 OTPs reached for today</span>
                        ) : resending ? (
                          <span>Sending fresh OTP...</span>
                        ) : (
                          <>
                            <RotateCcw size={12} aria-hidden="true" />
                            <span>Resend OTP</span>
                          </>
                        )}
                      </button>
                      {typeof remainingEmailOtps === 'number' && remainingEmailOtps > 0 && (
                        <p className="text-[10px] text-apple-muted">
                          {remainingEmailOtps} of 3 OTP resend/request allowance remaining for this email today
                        </p>
                      )}
                    </div>
                    <p className="text-[10px] text-temple-tan leading-tight">
                      Don&apos;t see the email? Check your <strong>Spam / Promotions</strong> folder and mark as &ldquo;Not Spam&rdquo;.
                    </p>
                    <button
                      type="button"
                      onClick={() => { setOtpBanner(null); setMode(otpPurpose === 'confirm' ? 'login' : 'signup') }}
                      className="text-temple-saffron text-xs font-medium hover:underline"
                    >
                      {otpPurpose === 'confirm' ? 'Back to Log In' : 'Back to Sign Up'}
                    </button>
                  </div>
                </form>
              ) : mode === 'forgot_password_otp' ? (
                <form onSubmit={handleVerifyResetPassword} className="space-y-4">
                  <p className="text-xs text-apple-muted">
                    Enter the 6-digit OTP sent to <strong className="text-apple-ink">{form.email}</strong>.
                  </p>
                  <div className="space-y-1">
                    <label htmlFor="auth-reset-otp" className="text-xs font-semibold text-temple-brown block">
                      6-Digit Reset OTP *
                    </label>
                    <input
                      id="auth-reset-otp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      placeholder="000000"
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                      required
                      className="w-full px-3 py-2.5 rounded-xl border border-temple-gold/50 bg-white text-lg text-center tracking-[0.4em] font-mono focus:ring-2 focus:ring-temple-saffron/30 transition"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="auth-reset-new-password" className="text-xs font-semibold text-temple-brown block">
                      New Password *
                    </label>
                    <div className="relative">
                      <input
                        id="auth-reset-new-password"
                        type={showPass ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        minLength={8}
                        placeholder="Min 8 chars, letters, numbers & special"
                        value={newPassword}
                        onChange={(e) => {
                          setNewPassword(e.target.value.replace(/\s/g, ''))
                          if (errors.newPassword) setErrors((prev) => ({ ...prev, newPassword: null }))
                        }}
                        className="w-full pr-10 pl-3 py-2.5 rounded-xl border border-temple-gold/50 bg-white text-sm focus:ring-2 focus:ring-temple-saffron/30 transition"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((s) => !s)}
                        aria-label={showPass ? 'Hide password' : 'Show password'}
                        aria-pressed={showPass}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-temple-tan hover:text-temple-brown"
                      >
                        {showPass ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                      </button>
                    </div>
                    {errors.newPassword && (
                      <p className="text-[11px] text-red-600 font-medium">{errors.newPassword}</p>
                    )}
                  </div>
                  <SubmitBtn loading={loading} label="Reset Password" />
                  <div className="text-center space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleResendOtp('reset')}
                      disabled={resending || loading || cooldownSeconds > 0 || remainingEmailOtps === 0 || dailyLimitReached}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-temple-saffron hover:underline disabled:opacity-50"
                    >
                      {cooldownSeconds > 0
                        ? `Resend OTP in ${cooldownSeconds}s`
                        : remainingEmailOtps === 0
                        ? 'Maximum 3 OTPs reached for today'
                        : resending
                        ? 'Sending...'
                        : 'Resend Reset OTP'}
                    </button>
                    <div>
                      <button
                        type="button"
                        onClick={() => { setOtpBanner(null); setMode('login') }}
                        className="inline-flex items-center gap-1.5 text-xs text-temple-tan font-semibold hover:underline"
                      >
                        <ArrowLeft size={13} aria-hidden="true" /> Back to Log In
                      </button>
                    </div>
                  </div>
                </form>
              ) : mode === 'forgot_password' ? (
                <form onSubmit={handleForgotPassword} className="space-y-4">
                  <div className="space-y-1">
                    <label htmlFor="auth-forgot-email" className="text-xs font-semibold text-temple-brown">
                      Email Address
                    </label>
                    <input
                      id="auth-forgot-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      placeholder="you@example.com"
                      value={form.email}
                      onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                      className="w-full px-3 py-2.5 rounded-xl border border-temple-gold/50 bg-white text-sm focus:ring-2 focus:ring-temple-saffron/30 focus:border-temple-saffron transition"
                    />
                  </div>
                  <SubmitBtn loading={loading} label="Send Reset OTP" />
                  <div className="text-center pt-2">
                    <button
                      type="button"
                      onClick={() => { setOtpBanner(null); setMode('login') }}
                      className="inline-flex items-center gap-1.5 text-xs text-temple-saffron font-semibold hover:underline"
                    >
                      <ArrowLeft size={13} aria-hidden="true" /> Back to Log In
                    </button>
                  </div>
                </form>
              ) : mode === 'signup' ? (
                <form onSubmit={handleSignUp} className="space-y-3.5" noValidate>
                  {/* Full Name & Age */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-8 space-y-1">
                      <label htmlFor="auth-signup-name" className="text-xs font-semibold text-temple-brown">
                        Full Name *
                      </label>
                      <input
                        id="auth-signup-name"
                        name="fullName"
                        type="text"
                        autoComplete="name"
                        required
                        placeholder="e.g. Ramesh Kumar or R. Kumar"
                        value={form.fullName}
                        onChange={(e) => {
                          const val = e.target.value
                          if (/^[A-Za-z .]*$/.test(val)) {
                            setForm((f) => ({ ...f, fullName: val }))
                            if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: null }))
                          }
                        }}
                        aria-invalid={errors.fullName ? 'true' : undefined}
                        aria-describedby="auth-signup-name-help"
                        className={`w-full px-3 py-2.5 rounded-xl border bg-white text-sm focus:ring-2 transition ${
                          errors.fullName ? 'border-red-400 focus:ring-red-200' : 'border-temple-gold/50 focus:ring-temple-saffron/30'
                        }`}
                      />
                      {errors.fullName ? (
                        <p id="auth-signup-name-help" className="text-[11px] text-red-600 font-medium">{errors.fullName}</p>
                      ) : (
                        <p id="auth-signup-name-help" className="text-[10px] text-apple-muted">Letters, single spaces, and dot (.).</p>
                      )}
                    </div>

                    <div className="sm:col-span-4 space-y-1">
                      <label htmlFor="auth-signup-age" className="text-xs font-semibold text-temple-brown">
                        Age *
                      </label>
                      <input
                        id="auth-signup-age"
                        name="age"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={110}
                        required
                        placeholder="Age"
                        value={form.age}
                        onChange={(e) => {
                          const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 3)
                          setForm((f) => ({ ...f, age: digitsOnly }))
                          if (errors.age) setErrors((prev) => ({ ...prev, age: null }))
                        }}
                        aria-invalid={errors.age ? 'true' : undefined}
                        aria-describedby="auth-signup-age-help"
                        className={`w-full px-3 py-2.5 rounded-xl border bg-white text-sm focus:ring-2 transition ${
                          errors.age ? 'border-red-400 focus:ring-red-200' : 'border-temple-gold/50 focus:ring-temple-saffron/30'
                        }`}
                      />
                      {errors.age ? (
                        <p id="auth-signup-age-help" className="text-[11px] text-red-600 font-medium">{errors.age}</p>
                      ) : (
                        <p id="auth-signup-age-help" className="text-[10px] text-apple-muted">1–110 years</p>
                      )}
                    </div>
                  </div>

                  {/* Phone with Country Code & Instant Check */}
                  <div className="space-y-1">
                    <div className="flex justify-between items-center">
                      <label htmlFor="auth-signup-phone" className="text-xs font-semibold text-temple-brown">
                        Mobile Number *
                      </label>
                      <button
                        type="button"
                        onClick={handleInstantPhoneCheck}
                        disabled={!form.phone || phoneCheckStatus === 'checking'}
                        className="text-[11px] font-semibold text-temple-saffron hover:text-temple-saffron-hover disabled:opacity-40 underline"
                      >
                        {phoneCheckStatus === 'checking' ? 'Validating...' : 'Instant Check'}
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <select
                        id="auth-signup-country"
                        aria-label="Country and dialing code"
                        value={countryIso}
                        onChange={(e) => {
                          const nextIso = e.target.value
                          const nextRule = getPhoneRule(nextIso)
                          setCountryIso(nextIso)
                          setForm((f) => ({ ...f, phone: f.phone.slice(0, nextRule.maxDigits) }))
                          setPhoneCheckStatus(null)
                          setPhoneCheckMsg('')
                          if (errors.phone) setErrors((prev) => ({ ...prev, phone: null }))
                        }}
                        className="px-2.5 py-2.5 rounded-xl border border-temple-gold/50 bg-white text-xs font-semibold focus:ring-2 focus:ring-temple-saffron/30 shrink-0 w-36 sm:w-44"
                      >
                        {COUNTRY_PHONE_RULES.map((c) => (
                          <option key={c.iso} value={c.iso}>{c.label}</option>
                        ))}
                      </select>
                      <div className="relative flex-1 min-w-0">
                        <input
                          id="auth-signup-phone"
                          name="phone"
                          type="tel"
                          inputMode="numeric"
                          autoComplete="tel-national"
                          required
                          maxLength={phoneRule.maxDigits}
                          placeholder={phoneRule.placeholder}
                          value={form.phone}
                          onChange={(e) => {
                            const val = e.target.value.replace(/\D/g, '').slice(0, phoneRule.maxDigits)
                            setForm((f) => ({ ...f, phone: val }))
                            setPhoneCheckStatus(null)
                            setPhoneCheckMsg('')
                            if (errors.phone) setErrors((prev) => ({ ...prev, phone: null }))
                          }}
                          aria-invalid={errors.phone ? 'true' : undefined}
                          aria-describedby="auth-signup-phone-help"
                          className={`w-full px-3 pr-20 py-2.5 rounded-xl border bg-white text-sm focus:ring-2 transition ${
                            errors.phone ? 'border-red-400 focus:ring-red-200' : 'border-temple-gold/50 focus:ring-temple-saffron/30'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={handleInstantPhoneCheck}
                          disabled={!form.phone || phoneCheckStatus === 'checking'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 px-2.5 py-1 text-[11px] font-bold rounded-lg bg-temple-cream hover:bg-amber-100 text-temple-brown border border-temple-gold/40 transition disabled:opacity-40"
                        >
                          {phoneCheckStatus === 'checking' ? <Loader2 size={12} className="animate-spin" aria-hidden="true" /> : 'Check'}
                        </button>
                      </div>
                    </div>
                    {phoneCheckMsg && (
                      <div
                        className={`flex items-center gap-1 text-[11px] font-medium mt-1 ${
                          phoneCheckStatus === 'available' ? 'text-temple-green' : 'text-red-600'
                        }`}
                      >
                        {phoneCheckStatus === 'available' ? <CheckCircle2 size={13} aria-hidden="true" /> : <AlertCircle size={13} aria-hidden="true" />}
                        {phoneCheckMsg}
                      </div>
                    )}
                    {errors.phone ? (
                      <p id="auth-signup-phone-help" className="text-[11px] text-red-600 font-medium">{errors.phone}</p>
                    ) : (
                      <p id="auth-signup-phone-help" className="text-[10px] text-apple-muted">{phoneRule.hint}</p>
                    )}
                  </div>

                  {/* Email with Instant Validation Button */}
                  <div className="space-y-1">
                    <div className="flex justify-between items-center">
                      <label htmlFor="auth-signup-email" className="text-xs font-semibold text-temple-brown">
                        Email Address *
                      </label>
                      <button
                        type="button"
                        onClick={handleInstantEmailCheck}
                        disabled={!form.email || emailCheckStatus === 'checking'}
                        className="text-[11px] font-semibold text-temple-saffron hover:text-temple-saffron-hover disabled:opacity-40 underline"
                      >
                        {emailCheckStatus === 'checking' ? 'Validating...' : 'Instant Check'}
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        id="auth-signup-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        required
                        placeholder="you@example.com"
                        value={form.email}
                        onChange={(e) => {
                          setForm((f) => ({ ...f, email: e.target.value.trim() }))
                          setEmailCheckStatus(null)
                          setEmailCheckMsg('')
                          if (errors.email) setErrors((prev) => ({ ...prev, email: null }))
                        }}
                        aria-invalid={errors.email ? 'true' : undefined}
                        className={`w-full px-3 py-2.5 pr-20 rounded-xl border bg-white text-sm focus:ring-2 transition ${
                          errors.email ? 'border-red-400 focus:ring-red-200' : 'border-temple-gold/50 focus:ring-temple-saffron/30'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={handleInstantEmailCheck}
                        disabled={!form.email || emailCheckStatus === 'checking'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 px-2.5 py-1 text-[11px] font-bold rounded-lg bg-temple-cream hover:bg-amber-100 text-temple-brown border border-temple-gold/40 transition disabled:opacity-40"
                      >
                        {emailCheckStatus === 'checking' ? <Loader2 size={12} className="animate-spin" aria-hidden="true" /> : 'Check'}
                      </button>
                    </div>
                    {emailCheckMsg && (
                      <div
                        className={`flex items-center gap-1 text-[11px] font-medium mt-1 ${
                          emailCheckStatus === 'available' ? 'text-temple-green' : 'text-red-600'
                        }`}
                      >
                        {emailCheckStatus === 'available' ? <CheckCircle2 size={13} aria-hidden="true" /> : <AlertCircle size={13} aria-hidden="true" />}
                        {emailCheckMsg}
                      </div>
                    )}
                    {errors.email && <p className="text-[11px] text-red-600 font-medium">{errors.email}</p>}
                  </div>

                  {/* Password Field */}
                  <div className="space-y-1">
                    <label htmlFor="auth-signup-password" className="text-xs font-semibold text-temple-brown">
                      Password *
                    </label>
                    <div className="relative">
                      <input
                        id="auth-signup-password"
                        name="password"
                        type={showPass ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={form.password}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\s/g, '')
                          setForm((f) => ({ ...f, password: val }))
                          setErrors((prev) => ({
                            ...prev,
                            password: null,
                            confirmPassword:
                              prev.confirmPassword && form.confirmPassword === val ? null : prev.confirmPassword,
                          }))
                        }}
                        required
                        minLength={8}
                        placeholder="Letters, numbers, special characters (no space)"
                        aria-invalid={errors.password ? 'true' : undefined}
                        aria-describedby="auth-signup-password-help"
                        className={`w-full pr-20 pl-3 py-2.5 rounded-xl border bg-white text-sm focus:ring-2 transition ${
                          errors.password ? 'border-red-400 focus:ring-red-200' : 'border-temple-gold/50 focus:ring-temple-saffron/30'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((s) => !s)}
                        aria-label={showPass ? 'Hide password' : 'View password'}
                        aria-pressed={showPass}
                        className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-lg bg-temple-cream hover:bg-amber-100 text-temple-brown border border-temple-gold/40 transition"
                      >
                        {showPass ? <EyeOff size={13} aria-hidden="true" /> : <Eye size={13} aria-hidden="true" />}
                        <span>{showPass ? 'Hide' : 'View'}</span>
                      </button>
                    </div>
                    {errors.password ? (
                      <p id="auth-signup-password-help" className="text-[11px] text-red-600 font-medium">{errors.password}</p>
                    ) : (
                      <p id="auth-signup-password-help" className="text-[10px] text-apple-muted">
                        Minimum 8 characters. Must contain letters, numbers &amp; special characters without spaces.
                      </p>
                    )}
                  </div>

                  {/* Confirm Password Field */}
                  <div className="space-y-1">
                    <label htmlFor="auth-signup-confirm-password" className="text-xs font-semibold text-temple-brown">
                      Confirm Password *
                    </label>
                    <div className="relative">
                      <input
                        id="auth-signup-confirm-password"
                        name="confirmPassword"
                        type={showConfirmPass ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={form.confirmPassword}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\s/g, '')
                          setForm((f) => ({ ...f, confirmPassword: val }))
                          setErrors((prev) => ({
                            ...prev,
                            confirmPassword: null,
                          }))
                        }}
                        onBlur={() => {
                          if (form.confirmPassword && form.confirmPassword !== form.password) {
                            setErrors((prev) => ({ ...prev, confirmPassword: 'Passwords do not match' }))
                          }
                        }}
                        required
                        minLength={8}
                        placeholder="Re-enter your password"
                        aria-invalid={errors.confirmPassword ? 'true' : undefined}
                        aria-describedby="auth-signup-confirm-password-help"
                        className={`w-full pr-20 pl-3 py-2.5 rounded-xl border bg-white text-sm focus:ring-2 transition ${
                          errors.confirmPassword
                            ? 'border-red-400 focus:ring-red-200'
                            : form.confirmPassword && form.confirmPassword === form.password
                            ? 'border-temple-green focus:ring-temple-green/20'
                            : 'border-temple-gold/50 focus:ring-temple-saffron/30'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPass((s) => !s)}
                        aria-label={showConfirmPass ? 'Hide confirm password' : 'View confirm password'}
                        aria-pressed={showConfirmPass}
                        className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-lg bg-temple-cream hover:bg-amber-100 text-temple-brown border border-temple-gold/40 transition"
                      >
                        {showConfirmPass ? <EyeOff size={13} aria-hidden="true" /> : <Eye size={13} aria-hidden="true" />}
                        <span>{showConfirmPass ? 'Hide' : 'View'}</span>
                      </button>
                    </div>
                    {errors.confirmPassword ? (
                      <p id="auth-signup-confirm-password-help" className="text-[11px] text-red-600 font-medium flex items-center gap-1">
                        <AlertCircle size={12} aria-hidden="true" />
                        <span>{errors.confirmPassword}</span>
                      </p>
                    ) : form.confirmPassword && form.confirmPassword === form.password ? (
                      <p id="auth-signup-confirm-password-help" className="text-[11px] text-temple-green font-medium flex items-center gap-1">
                        <CheckCircle2 size={12} aria-hidden="true" />
                        <span>Passwords match</span>
                      </p>
                    ) : (
                      <p id="auth-signup-confirm-password-help" className="text-[10px] text-apple-muted">
                        Re-enter the same password to confirm.
                      </p>
                    )}
                  </div>

                  <SubmitBtn loading={loading} label="Create Devotee Account" />
                  <p className="text-[10px] text-center text-temple-tan">
                    By signing up, you agree to our{' '}
                    <Link to="/terms-and-conditions" onClick={closeAuthModal} className="underline hover:text-temple-saffron">
                      Terms &amp; Conditions
                    </Link>{' '}
                    and{' '}
                    <Link to="/privacy-policy" onClick={closeAuthModal} className="underline hover:text-temple-saffron">
                      Privacy Policy
                    </Link>
                    .
                  </p>
                </form>
              ) : (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-1">
                    <label htmlFor="auth-login-email" className="text-xs font-semibold text-temple-brown">
                      Email Address
                    </label>
                    <input
                      id="auth-login-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      value={form.email}
                      onChange={(e) => setForm((f) => ({ ...f, email: e.target.value.trim() }))}
                      required
                      className="w-full px-3 py-2.5 rounded-xl border border-temple-gold/50 bg-white text-sm focus:ring-2 focus:ring-temple-saffron/30 focus:border-temple-saffron transition"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between items-center">
                      <label htmlFor="auth-login-password" className="text-xs font-semibold text-temple-brown">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => setMode('forgot_password')}
                        className="text-[11px] text-temple-saffron font-medium hover:underline"
                      >
                        Forgot Password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        id="auth-login-password"
                        name="password"
                        type={showPass ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={form.password}
                        onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                        required
                        className="w-full pr-10 pl-3 py-2.5 rounded-xl border border-temple-gold/50 bg-white text-sm focus:ring-2 focus:ring-temple-saffron/30 focus:border-temple-saffron transition"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((s) => !s)}
                        aria-label={showPass ? 'Hide password' : 'Show password'}
                        aria-pressed={showPass}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-temple-tan hover:text-temple-brown"
                      >
                        {showPass ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                      </button>
                    </div>
                  </div>

                  <SubmitBtn loading={loading} label="Log In" />

                  <p className="text-center text-xs text-temple-tan">
                    Don&apos;t have an account?{' '}
                    <button type="button" onClick={() => setMode('signup')} className="text-temple-saffron font-semibold hover:underline">
                      Sign Up
                    </button>
                  </p>
                </form>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function SubmitBtn({ loading, label }) {
  return (
    <motion.button
      type="submit"
      disabled={loading}
      whileHover={!loading ? { scale: 1.02 } : {}}
      whileTap={!loading ? { scale: 0.97 } : {}}
      className="w-full py-3 rounded-xl bg-temple-saffron hover:bg-temple-saffron-hover text-white font-bold text-sm shadow-glowing-orange transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
    >
      {loading ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : label}
    </motion.button>
  )
}
