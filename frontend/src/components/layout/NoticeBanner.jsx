import React from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { useNoticeStore } from '../../store'

export default function NoticeBanner() {
  const { notices, dismissed, dismiss } = useNoticeStore()
  const active = notices.filter((n) => !dismissed.includes(n.id) && n.type === 'banner')

  return (
    <AnimatePresence>
      {active.map((notice) => (
        <motion.div key={notice.id}
          initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="notice-banner"
        >
          <span className="font-semibold">{notice.title}:</span> <span>{notice.body}</span>
          <button
            type="button"
            onClick={() => dismiss(notice.id)}
            aria-label="Dismiss notice"
            className="absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center"
          >
            <X size={12} aria-hidden="true" />
          </button>
        </motion.div>
      ))}
    </AnimatePresence>
  )
}
