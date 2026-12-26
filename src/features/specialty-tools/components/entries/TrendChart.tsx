import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDate, parseDateOnly } from '../../../../utils/formatDate.ts'
import { isHigh, type Limit } from './entry-utils.ts'

// Validated against light and dark card surfaces (3:1 contrast).
const LINE = '#0d9488'
const HIGH = '#e11d48'
const HEIGHT = 200
const PAD = { top: 16, right: 44, bottom: 30, left: 16 }

export type TrendPoint = { id: string; date: string; value: number }


function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const node = ref.current
    if (!node) return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

function ticks(min: number, max: number, count = 4) {
  const span = max - min || Math.max(Math.abs(max) * 0.2, 1)
  const raw = span / count
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * magnitude).find((value) => value >= raw) ?? raw
  const start = Math.floor((min - (max === min ? span / 2 : 0)) / step) * step
  const end = Math.ceil((max + (max === min ? span / 2 : 0)) / step) * step
  const values: number[] = []
  for (let value = start; value <= end + step / 1000; value += step) values.push(Math.round(value * 100) / 100)
  return values
}

/**
 * One measurement over time. Readings above `high` are drawn red, with a
 * dashed line at the limit so the doctor sees how far over they are.
 * With `band`, the target range is shaded and readings outside it are red.
 */
export function TrendChart({ points, unit, label, high, band, empty }: { points: TrendPoint[]; unit: string; label: string; high?: Limit; band?: { low: number; high: number }; empty: string }) {
  const { i18n } = useTranslation()
  const [ref, width] = useWidth<HTMLDivElement>()
  const [active, setActive] = useState<number | null>(null)
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date))
  const xs = sorted.map((point) => parseDateOnly(point.date).getTime())
  const ys = sorted.map((point) => point.value)
  const withLimit = [...ys, ...(high && sorted.length ? [high.value] : []), ...(band && sorted.length ? [band.low, band.high] : [])]
  const yTicks = sorted.length ? ticks(Math.min(...withLimit), Math.max(...withLimit)) : []
  const yMin = yTicks[0] ?? 0
  const yMax = yTicks.at(-1) ?? 1

  const plotWidth = Math.max(width - PAD.left - PAD.right, 1)
  const plotHeight = HEIGHT - PAD.top - PAD.bottom
  const first = Math.min(...xs)
  const last = Math.max(...xs)
  const INSET = 14
  const x = (value: number) => PAD.left + (last === first ? plotWidth / 2 : INSET + ((value - first) / (last - first)) * (plotWidth - INSET * 2))
  const y = (value: number) => PAD.top + plotHeight - ((value - yMin) / (yMax - yMin || 1)) * plotHeight
  const coords = sorted.map((point, index) => ({ point, cx: x(xs[index]), cy: y(ys[index]), over: isHigh(point.value, high) || (band != null && (point.value < band.low || point.value > band.high)) }))
  const path = coords.map(({ cx, cy }, index) => `${index === 0 ? 'M' : 'L'}${cx},${cy}`).join(' ')
  const current = active !== null ? coords[active] : null
  const rtl = i18n.dir() === 'rtl'
  const anchor = (side: 'left' | 'right') => ((side === 'left') !== rtl ? 'start' : 'end')
  const day = (date: string) => formatDate(date, i18n.language)

  if (!sorted.length) return <p className="py-8 text-center text-sm text-slate-500">{empty}</p>

  return (
    <div ref={ref} dir="ltr" className="relative w-full">
      {current ? (
        <div className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-md bg-slate-900 px-2 py-1 text-xs whitespace-nowrap text-white shadow dark:bg-slate-100 dark:text-slate-900" style={{ left: current.cx }}>
          <span className="font-semibold tabular-nums">{current.point.value} {unit}</span> · {day(current.point.date)}
        </div>
      ) : null}
      {width > 0 ? (
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={label}
          onPointerMove={(event) => {
            const position = event.clientX - event.currentTarget.getBoundingClientRect().left
            let best = 0
            coords.forEach(({ cx }, index) => {
              if (Math.abs(cx - position) < Math.abs(coords[best].cx - position)) best = index
            })
            setActive(best)
          }}
          onPointerLeave={() => setActive(null)}
        >
          {yTicks.map((value) => (
            <g key={value}>
              <line x1={PAD.left} x2={PAD.left + plotWidth} y1={y(value)} y2={y(value)} className={value === yMin ? 'stroke-slate-300 dark:stroke-slate-600' : 'stroke-slate-200 dark:stroke-slate-700'} strokeWidth={1} />
              <text x={PAD.left + plotWidth + 6} y={y(value) + 4} className="fill-slate-500 text-[11px] tabular-nums dark:fill-slate-400">{value}</text>
            </g>
          ))}
          {band ? <rect x={PAD.left} width={plotWidth} y={y(band.high)} height={Math.max(y(band.low) - y(band.high), 0)} className="fill-teal-500/15 dark:fill-teal-400/15" aria-hidden /> : null}
          {high ? <line x1={PAD.left} x2={PAD.left + plotWidth} y1={y(high.value)} y2={y(high.value)} stroke={HIGH} strokeOpacity={0.6} strokeDasharray="4 4" strokeWidth={1} /> : null}
          <text x={coords[0].cx} y={HEIGHT - 8} direction={rtl ? 'rtl' : 'ltr'} textAnchor={coords.length === 1 ? 'middle' : anchor('left')} className="fill-slate-500 text-[11px] dark:fill-slate-400">
            {day(coords[0].point.date)}
          </text>
          {coords.length > 1 ? (
            <text x={coords[coords.length - 1].cx} y={HEIGHT - 8} direction={rtl ? 'rtl' : 'ltr'} textAnchor={anchor('right')} className="fill-slate-500 text-[11px] dark:fill-slate-400">
              {day(coords[coords.length - 1].point.date)}
            </text>
          ) : null}
          {current ? <line x1={current.cx} x2={current.cx} y1={PAD.top} y2={PAD.top + plotHeight} className="stroke-slate-300 dark:stroke-slate-600" strokeWidth={1} /> : null}
          <path d={path} fill="none" stroke={LINE} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {coords.map(({ point, cx, cy, over }, index) => (
            <g key={point.id}>
              <circle cx={cx} cy={cy} r={active === index ? 6 : 4} fill={over ? HIGH : LINE} strokeWidth={2} className="stroke-white dark:stroke-slate-900" />
              <circle
                cx={cx}
                cy={cy}
                r={14}
                fill="transparent"
                tabIndex={0}
                aria-label={`${day(point.date)}: ${point.value} ${unit}`}
                className="cursor-pointer outline-none"
                onFocus={() => setActive(index)}
                onBlur={() => setActive(null)}
              />
            </g>
          ))}
        </svg>
      ) : null}
    </div>
  )
}

/** Pill buttons to switch which measurement the chart shows. */
export function MetricTabs<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (value: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1" role="tablist">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={value === option.value}
          onClick={() => onChange(option.value)}
          className={value === option.value ? 'rounded-full bg-teal-700 px-3 py-1 text-sm text-white' : 'rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-200'}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
