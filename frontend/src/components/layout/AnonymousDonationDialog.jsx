import React, { useEffect, useRef } from 'react'
import { Receipt, LogIn, UserPlus, X } from 'lucide-react'
import { useAuthStore } from '../../store'

export default function AnonymousDonationDialog({
  isOpen,
  amount,
  onClose,
  onContinueAnonymous,
}) {
  const dialogRef = useRef(null)
  const loginButtonRef = useRef(null)
  const { openAuthModal } = useAuthStore()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal()
        loginButtonRef.current?.focus()
      }
    } else if (dialog.open) {
      dialog.close()
      dialog.returnValue = ''
    }
  }, [isOpen])

  const closeImmediately = () => {
    const dialog = dialogRef.current
    if (dialog?.open) {
      dialog.close()
      dialog.returnValue = ''
    }
    onClose?.()
  }

  const handleOpenAuth = (mode) => {
    closeImmediately()
    openAuthModal(mode)
  }

  const handleContinue = () => {
    closeImmediately()
    onContinueAnonymous?.()
  }

  const formattedAmount = amount && Number(amount) > 0
    ? `₹${Number(amount).toLocaleString('en-IN')}`
    : ''

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="anon-donation-title"
      aria-describedby="anon-donation-desc"
      onCancel={(e) => {
        e.preventDefault()
        closeImmediately()
      }}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = ''
        if (isOpen) onClose?.()
      }}
      className="p-0 m-auto bg-transparent max-w-md w-[calc(100%-2rem)] rounded-[24px]"
    >
      <div
        className="bg-[var(--surface)] rounded-[24px] p-6 space-y-5 surface-hairline relative"
        style={{ boxShadow: 'var(--shadow-modal)' }}
      >
        <button
          type="button"
          onClick={closeImmediately}
          aria-label="Close popup"
          className="pressable absolute top-4 right-4 w-8 h-8 rounded-full bg-[var(--surface-subtle)] surface-hairline text-[var(--ink-muted)] hover:text-[var(--ink)] flex items-center justify-center cursor-pointer"
        >
          <X size={15} aria-hidden="true" />
        </button>

        <div className="flex items-start gap-3.5 pr-7">
          <div className="w-11 h-11 shrink-0 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-[var(--accent)]">
            <Receipt size={21} aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 id="anon-donation-title" className="section-title font-serif text-xl font-bold text-[var(--ink)]">
              No Receipt for Anonymous Donations
            </h1>
            <p id="anon-donation-desc" className="text-xs sm:text-sm text-[var(--ink-secondary)] leading-relaxed">
              You will <strong>not</strong> receive a digital receipt or 80G tax certificate for an anonymous
              offering{formattedAmount ? ` of ${formattedAmount}` : ''}. Only by logging in or creating an
              account will a receipt be issued and saved for your donation.
            </p>
          </div>
        </div>

        <div className="space-y-2.5 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              ref={loginButtonRef}
              type="button"
              onClick={() => handleOpenAuth('login')}
              className="pressable w-full py-2.5 px-4 rounded-full bg-[var(--temple-green)] hover:bg-[#3d491e] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
            >
              <LogIn size={15} aria-hidden="true" />
              <span>Log In</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenAuth('signup')}
              className="pressable w-full py-2.5 px-4 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
            >
              <UserPlus size={15} aria-hidden="true" />
              <span>Create Account</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleContinue}
            className="pressable w-full py-2.5 px-4 rounded-full bg-[var(--surface-subtle)] surface-hairline text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--surface-muted)] text-xs sm:text-sm font-semibold cursor-pointer"
          >
            Continue Anonymously (No Receipt)
          </button>
        </div>
      </div>
    </dialog>
  )
}
