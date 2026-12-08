import { cn } from '../../utils/cn.ts'

type BrandMarkProps = {
  className?: string
  /** 'teal' on light pages, 'light' on teal or dark backgrounds. */
  tone?: 'teal' | 'light'
}

/** The Eyadix mark: a lowercase e whose bar is a heartbeat line. */
export function BrandMark({ className, tone = 'teal' }: BrandMarkProps) {
  const ground = tone === 'teal' ? '#0b5d57' : '#ffffff'
  const letter = tone === 'teal' ? '#ffffff' : '#0b5d57'
  return (
    <svg viewBox="0 0 64 64" className={cn('h-10 w-10 shrink-0', className)} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill={ground} />
      <path d="M47.5 41.5A17 17 0 1 1 49 28" fill="none" stroke={letter} strokeWidth="5.5" strokeLinecap="round" />
      <path d="M15 32h9l3.5-7 4.5 13 3.5-6H49" fill="none" stroke="#ff7a59" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
