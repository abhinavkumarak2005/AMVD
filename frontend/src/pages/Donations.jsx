import React, { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { Loader2, Lock, ShieldCheck } from 'lucide-react'
import Header from '../components/layout/Header'
import Footer from '../components/layout/Footer'
import { useAuthStore } from '../store'
import api from '../lib/api'
import { toast } from 'sonner'
import ExemptionModal from '../components/layout/ExemptionModal'
import AnonymousDonationDialog from '../components/layout/AnonymousDonationDialog'
import { TEMPLE_INFO } from '../lib/templeConfig'

export default function Donations() {
  const { session, openAuthModal } = useAuthStore()
  const navigate = useNavigate()
  const location = useLocation()

  const PRESETS = [100, 500, 1000, 2500, 5000]

  const initialAmount = location.state?.amount ? parseInt(location.state.amount, 10) : 1000
  const isInitialCustom = location.state?.amount && !PRESETS.includes(initialAmount)

  const [amount, setAmount] = useState(isInitialCustom ? 0 : initialAmount)
  const [isCustom, setIsCustom] = useState(isInitialCustom)
  const [customAmount, setCustomAmount] = useState(isInitialCustom ? location.state.amount.toString() : '')
  const [loading, setLoading] = useState(false)
  const [exemptionLimit, setExemptionLimit] = useState(10000)

  const [showAuthOptions, setShowAuthOptions] = useState(Boolean(location.state?.anonymous))
  const [showAnonDialog, setShowAnonDialog] = useState(false)
  const [acknowledgedAnonAmount, setAcknowledgedAnonAmount] = useState(
    location.state?.confirmedAnonymousAmount ?? null
  )

  // Modal State
  const [showModal, setShowModal] = useState(false)
  const [txDetails, setTxDetails] = useState(null)

  React.useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL}/api/settings`)
      .then((res) => res.json())
      .then((data) => {
        if (data['80g_minimum_amount']) setExemptionLimit(Number(data['80g_minimum_amount']))
      })
      .catch(console.error)
  }, [])

  const executeDonation = async (finalAmount) => {
    setLoading(true)
    try {
      const { data } = await api.post('/api/donations/create', {
        amount_rupees: finalAmount,
        user_id: session?.user?.id || null,
        notes: 'General E-Undiyal',
      })

      const rzp = new window.Razorpay({
        key: import.meta.env.VITE_RAZORPAY_KEY_ID,
        order_id: data.order_id,
        amount: data.amount_rupees * 100,
        currency: 'INR',
        name: TEMPLE_INFO.shortName,
        description: 'Make Your Offering',
        handler: async (response) => {
          try {
            const res = await api.post('/api/donations/verify', {
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_signature: response.razorpay_signature,
            })

            toast.success('Thank you for your generous offering!')

            if (finalAmount >= exemptionLimit && res.data.id) {
              setTxDetails({ id: res.data.id, reference: res.data.reference, amount_rupees: finalAmount })
              setShowModal(true)
            } else if (session?.user) {
              navigate('/dashboard/receipts')
            } else {
              setAmount(100)
              setIsCustom(false)
              setCustomAmount('')
            }
          } catch (e) {
            console.error('Verify failed', e)
            toast.success('Thank you for your generous offering!')
            if (session?.user) navigate('/dashboard/receipts')
          }
        },
        modal: {
          ondismiss: () => {
            toast.info('Offering cancelled')
            api.put(`/api/donations/order/${data.order_id}/cancel`).catch(console.error)
          },
        },
      })
      rzp.open()
    } catch (err) {
      toast.error('Failed to initiate offering. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleDonate = async (forceAnonymous = false) => {
    if (!session && !forceAnonymous && !showAuthOptions) {
      setShowAuthOptions(true)
      return
    }

    const finalAmount = isCustom ? parseInt(customAmount, 10) : amount

    if (isNaN(finalAmount) || finalAmount < 10) {
      toast.error('Please enter a valid amount (minimum ₹10)')
      return
    }

    if (!session && forceAnonymous && acknowledgedAnonAmount !== finalAmount) {
      setShowAnonDialog(true)
      return
    }

    await executeDonation(finalAmount)
  }

  const formatCurrency = (val) => {
    if (isNaN(val)) return '0'
    return new Intl.NumberFormat('en-IN').format(val)
  }

  return (
    <div className="min-h-dvh flex flex-col">
      <Header />
      <main id="main-content" tabIndex={-1} className="flex-1 flex items-center justify-center py-12 px-4">
        <div className="surface-card w-full max-w-md rounded-[26px] p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-1.5">
            <p className="eyebrow text-[var(--ink-muted)] inline-flex items-center gap-1.5">
              <ShieldCheck size={13} className="text-[var(--temple-green)]" aria-hidden="true" />
              <span>Official e-Hundi Treasury</span>
            </p>
            <h1 className="display-title font-serif text-3xl sm:text-4xl font-bold text-[var(--ink)]">
              Make Your Offering
            </h1>
            <p className="text-[var(--ink-secondary)] text-sm">
              Choose an amount or enter your own contribution
            </p>
          </div>

          <div className="space-y-5">
            {/* Amount Grid */}
            <div className="grid grid-cols-3 gap-2.5">
              {PRESETS.map((amt) => {
                const active = !isCustom && amount === amt
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => {
                      setAmount(amt)
                      setIsCustom(false)
                    }}
                    className={`pressable py-3 rounded-xl font-semibold text-sm sm:text-base tabular-nums cursor-pointer ${
                      active
                        ? 'bg-[var(--temple-green)] text-white shadow-sm'
                        : 'bg-[var(--surface-subtle)] text-[var(--ink)] surface-hairline hover:bg-[var(--surface-muted)]'
                    }`}
                  >
                    ₹{formatCurrency(amt)}
                  </button>
                )
              })}

              <button
                type="button"
                onClick={() => setIsCustom(true)}
                className={`pressable py-3 rounded-xl font-semibold text-sm sm:text-base cursor-pointer ${
                  isCustom
                    ? 'bg-[var(--ink)] text-white shadow-sm'
                    : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)] surface-hairline hover:bg-[var(--surface-muted)]'
                }`}
              >
                Custom
              </button>
            </div>

            {/* Custom Amount Input */}
            {isCustom && (
              <div className="relative">
                <label htmlFor="donations-custom-amount" className="sr-only">
                  Custom offering amount in rupees
                </label>
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none" aria-hidden="true">
                  <span className="text-[var(--ink-muted)] font-semibold text-lg">₹</span>
                </div>
                <input
                  id="donations-custom-amount"
                  name="customAmount"
                  type="number"
                  min={10}
                  inputMode="numeric"
                  value={customAmount}
                  onChange={(e) => setCustomAmount(e.target.value)}
                  placeholder="Enter custom amount"
                  className="field-control w-full pl-9 pr-4 py-3 rounded-xl text-base font-medium tabular-nums"
                  autoFocus
                />
              </div>
            )}

            {/* Refund Note */}
            <p className="text-xs text-[var(--ink-muted)] text-center">
              * Refund will not be applicable once the payment is completed.
            </p>

            {/* Submit Buttons */}
            {(!session && showAuthOptions) ? (
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => handleDonate(true)}
                  disabled={loading || (isCustom && (!customAmount || parseInt(customAmount, 10) < 10))}
                  className="pressable w-full py-3.5 rounded-full bg-[var(--temple-green)] hover:bg-[#3d491c] text-white font-semibold text-sm sm:text-base flex items-center justify-center gap-2 shadow-sm disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer tabular-nums"
                >
                  {loading ? (
                    <Loader2 size={20} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <>Donate Anonymously ₹{formatCurrency(isCustom ? (parseInt(customAmount, 10) || 0) : amount)}</>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="pressable w-full py-3 rounded-full bg-[var(--surface)] surface-hairline hover:bg-[var(--surface-subtle)] text-[var(--ink)] font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  Login to track your offering
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => handleDonate(false)}
                disabled={loading || (isCustom && (!customAmount || parseInt(customAmount, 10) < 10))}
                className="pressable w-full py-3.5 rounded-full bg-[var(--temple-green)] hover:bg-[#3d491c] text-white font-semibold text-base flex items-center justify-center gap-2 shadow-sm disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer tabular-nums"
              >
                {loading ? (
                  <Loader2 size={20} className="animate-spin" aria-hidden="true" />
                ) : (
                  <>
                    <span>Donate ₹{formatCurrency(isCustom ? (parseInt(customAmount, 10) || 0) : amount)}</span>
                    <Lock size={16} className="text-white/90" aria-hidden="true" />
                  </>
                )}
              </button>
            )}

            {/* Trust, Registration & Payment Methods Sub-tile */}
            <div className="surface-tile rounded-2xl p-4 text-center space-y-2">
              <p className="text-xs font-semibold text-[var(--ink)]">
                Official Registration: {TEMPLE_INFO.registration}
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)]">
                Instant digital receipt · 80G tax exemption eligible above ₹{exemptionLimit.toLocaleString('en-IN')}
              </p>
              <div className="pt-1.5 border-t border-[var(--border-subtle)] space-y-1.5">
                <p className="text-[11px] font-medium text-[var(--ink-muted)]">
                  Secured by Razorpay · UPI · Cards · Net Banking · Wallets
                </p>
                <div className="flex items-center justify-center gap-4 text-[11px] font-bold">
                  <span className="text-[#1A1F71]">VISA</span>
                  <span className="text-[#EB001B]">Mastercard</span>
                  <span className="text-[#FF7A00]">UPI</span>
                  <span className="text-[#4A5822]">NetBanking</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <AnonymousDonationDialog
        isOpen={showAnonDialog}
        amount={isCustom ? parseInt(customAmount, 10) || 0 : amount}
        onClose={() => setShowAnonDialog(false)}
        onContinueAnonymous={() => {
          const finalAmount = isCustom ? parseInt(customAmount, 10) : amount
          setAcknowledgedAnonAmount(finalAmount)
          executeDonation(finalAmount)
        }}
      />

      <ExemptionModal
        isOpen={showModal}
        onClose={() => {
          setShowModal(false)
          navigate('/dashboard/receipts')
        }}
        type="donation"
        entity={txDetails}
        onSuccess={() => {
          setShowModal(false)
          navigate('/dashboard/receipts')
        }}
      />

      <Footer />
    </div>
  )
}
