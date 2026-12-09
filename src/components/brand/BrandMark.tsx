import { useId } from 'react'
import { cn } from '../../utils/cn.ts'

type BrandMarkProps = {
  className?: string
  /** Kept for callers; the mark looks the same on light and dark backgrounds. */
  tone?: 'teal' | 'light'
}

/** The Eyadix mark: a lowercase e whose bar is a heartbeat line, on the teal-to-cyan of the active menu item. */
export function BrandMark({ className }: BrandMarkProps) {
  const gradient = `brand-${useId().replace(/:/g, '')}`
  return (
    <svg viewBox="0 0 64 64" className={cn('h-10 w-10 shrink-0', className)} aria-hidden="true">
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2dd4bf" />
          <stop offset="1" stopColor="#67e8f9" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${gradient})`} />
      <path d="M47.5 41.5A17 17 0 1 1 49 28" fill="none" stroke="#020617" strokeWidth="5.5" strokeLinecap="round" />
      <path d="M15 32h9l3.5-7 4.5 13 3.5-6H49" fill="none" stroke="#ff7a59" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
