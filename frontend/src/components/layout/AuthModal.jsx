import React, { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Eye, EyeOff, Loader2, CheckCircle2, AlertCircle, ArrowLeft } from 'lucide-react'
import { useAuthStore } from '../../store'
import { supabase } from '../../lib/supabaseClient'
import { toast } from 'sonner'
import logoGold from '../../assets/logo-gold.png'
import { COUNTRY_PHONE_RULES, getPhoneRule, validatePhoneForCountry } from '../../lib/formatters'

export default function AuthModal() {
  const { authModalOpen, authModalMode, closeAuthModal } = useAuthStore()
  const [mode, setMode] = useState('login') // 'login' | 'signup' | 'otp' | 'forgot_password'
  const [loading, setLoading] = useState(false)
  const [showPass, setShowPass] = useState(false)
  const [otp, setOtp] = useState('')

  // Form State
  const [countryIso, setCountryIso] = useState('IN')
  const [form, setForm] = useState({ fullName: '', age: '', phone: '', email: '', password: '' })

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

  // Sync mode from store
  useEffect(() => {
    if (authModalOpen) {
      setMode(authModalMode)
      setOtp('')
      setErrors({})
      setPhoneCheckStatus(null)
      setPhoneCheckMsg('')
      setEmailCheckStatus(null)
      setEmailCheckMsg('')
    }
  }, [authModalOpen, authModalMode])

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

    setErrors(errs)
    return Object.keys(errs).length === 0
  }

  const handleSignUp = async (e) => {
    e.preventDefault()
    if (!validateForm()) {
      toast.error('Please fix the validation errors on screen')
      return
    }

    setLoading(true)
    const fullPhoneNumber = `${countryCode} ${form.phone.trim()}`
    try {
      const { data: checkData, error: checkError } = await supabase.rpc('check_user_exists', {
        p_email: form.email.trim(),
        p_phone: fullPhoneNumber,
      })

      if (!checkError && checkData) {
        if (checkData.phone_exists) {
          toast.error('Phone number already exists')
          setErrors((prev) => ({ ...prev, phone: 'Phone number already registered' }))
          setLoading(false)
          return
        }
        if (checkData.email_exists) {
          toast.error('Email already exists. Please log in.')
          setErrors((prev) => ({ ...prev, email: 'Email already registered. Please log in.' }))
          setMode('login')
          setLoading(false)
          return
        }
      }

      const parsedAge = parseInt(form.age, 10)
      const { error } = await supabase.auth.signUp({
        email: form.email.trim(),
        password: form.password,
        options: {
          data: {
            full_name: form.fullName.trim(),
            age: parsedAge,
            phone: fullPhoneNumber,
            country_code: countryCode,
            country_iso: countryIso,
          },
        },
      })

      if (error) throw error

      toast.success('Verification code sent! Check your email.')
      setMode('otp')
    } catch (err) {
      toast.error(err.message || 'Sign up failed')
    } finally {
      setLoading(false)
    }
  }

  const handleVerifyOtp = async (e) => {
    e.preventDefault()
    setLoading(true)
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: form.email.trim(),
        token: otp.trim(),
        type: 'signup',
      })
      if (error) throw error
      toast.success('Email verified successfully! Welcome to the temple community.')
      closeAuthModal()
    } catch (err) {
      toast.error(err.message || 'Verification failed. Please re-check the OTP.')
    } finally {
      setLoading(false)
    }
  }

  const handleLogin = async (e) => {
    e.preventDefault()
    setLoading(true)
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: form.email.trim(),
        password: form.password,
      })

      if (error) {
        if (error.message.toLowerCase().includes('email not confirmed')) {
          await supabase.auth.resend({ type: 'signup', email: form.email.trim() })
          toast.info('Account unverified. We have sent a fresh OTP to your email!')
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
    if (!form.email.trim()) {
      toast.error('Please enter your registered email address')
      return
    }
    setLoading(true)
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(form.email.trim(), {
        redirectTo: `${window.location.origin}/dashboard`,
      })
      if (error) throw error
      toast.success('Password reset instructions sent! Please check your email inbox & spam.')
      setMode('login')
    } catch (err) {
      toast.error(err.message || 'Failed to send password reset email')
    } finally {
      setLoading(false)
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
                  : mode === 'signup'
                  ? 'Join the Devotee Community'
                  : mode === 'forgot_password'
                  ? 'Reset Your Password'
                  : 'Welcome Back'}
              </h1>
              <p className="text-xs text-temple-tan mt-1">
                {mode === 'otp'
                  ? 'Enter the 6-digit code sent to your email'
                  : mode === 'signup'
                  ? 'Create your account to book services and donate'
                  : mode === 'forgot_password'
                  ? 'Enter your registered email address to receive a secure password reset link'
                  : 'Log in to book services and make offerings'}
              </p>

              {mode !== 'otp' && mode !== 'forgot_password' && (
                <div className="flex mt-4 bg-black/5 rounded-xl p-1" role="tablist" aria-label="Authentication mode">
                  {['login', 'signup'].map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="tab"
                      aria-selected={mode === m}
                      onClick={() => { setMode(m); setErrors({}) }}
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
            <div className="p-6">
              {mode === 'otp' ? (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <div className="text-center py-2">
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
                  <div className="text-center mt-2 space-y-3">
                    <p className="text-[10px] text-temple-tan leading-tight">
                      Don&apos;t see the email? Please check your <strong>SPAM folder</strong>. <br />
                      If you find it there, please mark it as &ldquo;Not Spam&rdquo; to help other devotees receive updates smoothly.
                    </p>
                    <button type="button" onClick={() => setMode('signup')} className="text-temple-saffron text-sm font-medium hover:underline">
                      Back to Sign Up
                    </button>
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
                  <SubmitBtn loading={loading} label="Send Reset Link" />
                  <div className="text-center pt-2">
                    <button
                      type="button"
                      onClick={() => setMode('login')}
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
                          if (errors.password) setErrors((prev) => ({ ...prev, password: null }))
                        }}
                        required
                        minLength={8}
                        placeholder="Letters, numbers, special characters (no space)"
                        aria-invalid={errors.password ? 'true' : undefined}
                        aria-describedby="auth-signup-password-help"
                        className={`w-full pr-10 pl-3 py-2.5 rounded-xl border bg-white text-sm focus:ring-2 transition ${
                          errors.password ? 'border-red-400 focus:ring-red-200' : 'border-temple-gold/50 focus:ring-temple-saffron/30'
                        }`}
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
                    {errors.password ? (
                      <p id="auth-signup-password-help" className="text-[11px] text-red-600 font-medium">{errors.password}</p>
                    ) : (
                      <p id="auth-signup-password-help" className="text-[10px] text-apple-muted">
                        Minimum 8 characters. Must contain letters, numbers &amp; special characters without spaces.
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
