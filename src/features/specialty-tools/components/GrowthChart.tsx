import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { GrowthEntry, GrowthMetric } from '../../../types/specialty-tools.types.ts'
import { formatDate, parseDateOnly } from '../../../utils/formatDate.ts'
import { formatPercentile, hasCurves, percentileCurves, percentileOf } from '../growth-percentiles.ts'


// Validated against light and dark card surfaces (3:1 contrast).
const LINE = '#0d9488'
const HEIGHT = 220
const PAD = { top: 16, right: 44, bottom: 30, left: 16 }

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

/** Rounded, evenly spaced y-axis ticks that cover [min, max]. */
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

/** One measurement over the child's age (or over time when the birth date isn't known). */
export function GrowthChart({ entries, metric, unit, ageLabel, sex = '' }: { entries: GrowthEntry[]; metric: GrowthMetric; unit: string; ageLabel: (months: number) => string; sex?: string }) {
  const { t, i18n } = useTranslation()
  const [ref, width] = useWidth<HTMLDivElement>()
  const [active, setActive] = useState<number | null>(null)
  const points = entries.filter((entry) => entry[metric] != null)
  const byAge = points.every((entry) => entry.ageMonths != null)
  const xs = points.map((entry) => (byAge ? (entry.ageMonths as number) : parseDateOnly(entry.takenOn).getTime()))
  const ys = points.map((entry) => entry[metric] as number)
  // WHO percentile curves behind the child's line, when the sex and ages (0–5 years) allow it.
  const withCurves = byAge && points.length > 0 && points.every((entry) => hasCurves(sex, entry.ageMonths))
  const curveFrom = withCurves ? Math.max(0, Math.min(...xs) - 1) : 0
  const curveTo = withCurves ? Math.min(60, Math.max(...xs, curveFrom + 6) + 1) : 0
  const curves = withCurves && (sex === 'male' || sex === 'female') ? percentileCurves(sex, metric, curveFrom, curveTo) : []
  const curveValues = curves.flatMap((curve) => curve.points.map((point) => point.value))
  const yTicks = points.length ? ticks(Math.min(...ys, ...curveValues), Math.max(...ys, ...curveValues)) : []
  const yMin = yTicks[0] ?? 0
  const yMax = yTicks.at(-1) ?? 1

  const plotWidth = Math.max(width - PAD.left - PAD.right, 1)
  const plotHeight = HEIGHT - PAD.top - PAD.bottom
  const first = withCurves ? curveFrom : Math.min(...xs)
  const last = withCurves ? curveTo : Math.max(...xs)
  const INSET = 14
  const x = (value: number) => PAD.left + (last === first ? plotWidth / 2 : INSET + ((value - first) / (last - first)) * (plotWidth - INSET * 2))
  const y = (value: number) => PAD.top + plotHeight - ((value - yMin) / (yMax - yMin || 1)) * plotHeight
  const coords = points.map((entry, index) => ({ entry, cx: x(xs[index]), cy: y(ys[index]) }))
  const path = coords.map(({ cx, cy }, index) => `${index === 0 ? 'M' : 'L'}${cx},${cy}`).join(' ')
  const xLabel = (entry: GrowthEntry) => (byAge ? ageLabel(entry.ageMonths as number) : formatDate(entry.takenOn, i18n.language))
  const current = active !== null ? coords[active] : null
  const rtl = i18n.dir() === 'rtl'
  const curvePath = (index: number) => curves[index].points.map((point, i) => `${i === 0 ? 'M' : 'L'}${x(point.age)},${y(point.value)}`).join(' ')
  const band = (low: number, high: number) =>
    `${curvePath(low)} ${[...curves[high].points].reverse().map((point) => `L${x(point.age)},${y(point.value)}`).join(' ')} Z`
  // Name the 3rd, 50th and 97th curves at their right end, skipping labels that would touch.
  const curveLabels: { p: number; cx: number; cy: number }[] = []
  curves.forEach((curve) => {
    if (![3, 50, 97].includes(curve.p)) return
    const end = curve.points[curve.points.length - 1]
    const label = { p: curve.p, cx: x(end.age), cy: y(end.value) }
    if (curveLabels.every((other) => Math.abs(other.cy - label.cy) >= 10)) curveLabels.push(label)
  })
  const activePercentile = current ? percentileOf(sex, metric, current.entry.ageMonths, current.entry[metric]) : null
  // Labels in the reading direction; 'end' is the left edge for right-to-left text.
  const anchor = (side: 'left' | 'right') => ((side === 'left') !== rtl ? 'start' : 'end')

  if (!points.length) {
    return <p className="py-8 text-center text-sm text-slate-500">{t('tools.growth.noData')}</p>
  }

  return (
    <div ref={ref} dir="ltr" className="relative w-full">
      {current ? (
        <div dir={rtl ? 'rtl' : 'ltr'} className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-xs text-white shadow dark:bg-slate-100 dark:text-slate-900" style={{ left: current.cx }}>
          <span className="font-semibold tabular-nums">{current.entry[metric]} {unit}</span> · {xLabel(current.entry)}
          {activePercentile != null ? <> · {t('tools.growth.percentile', { value: formatPercentile(activePercentile) })}</> : null}
        </div>
      ) : null}
      {width > 0 ? (
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={t('tools.growth.chartLabel', { metric: t(`tools.growth.${metric}`) })}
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
          {curves.length ? (
            <g aria-hidden>
              <path d={band(0, 4)} className="fill-teal-500/10 dark:fill-teal-400/10" />
              <path d={band(1, 3)} className="fill-teal-500/15 dark:fill-teal-400/15" />
              {curves.map((curve, index) => (
                <path key={curve.p} d={curvePath(index)} fill="none" strokeWidth={1} strokeDasharray={curve.p === 50 ? undefined : '3 3'} className={curve.p === 50 ? 'stroke-teal-600/50' : 'stroke-teal-600/30'} />
              ))}
              {curveLabels.map(({ p, cx, cy }) => (
                <text key={p} x={cx - 3} y={cy - 3} textAnchor="end" className="fill-teal-700/70 text-[9px] tabular-nums dark:fill-teal-300/70">
                  {p}
                </text>
              ))}
            </g>
          ) : null}
          <text x={coords[0].cx} y={HEIGHT - 8} direction={rtl ? 'rtl' : 'ltr'} textAnchor={coords.length === 1 ? 'middle' : anchor('left')} className="fill-slate-500 text-[11px] dark:fill-slate-400">
            {xLabel(coords[0].entry)}
          </text>
          {coords.length > 1 ? (
            <text x={coords[coords.length - 1].cx} y={HEIGHT - 8} direction={rtl ? 'rtl' : 'ltr'} textAnchor={anchor('right')} className="fill-slate-500 text-[11px] dark:fill-slate-400">
              {xLabel(coords[coords.length - 1].entry)}
            </text>
          ) : null}
          {current ? <line x1={current.cx} x2={current.cx} y1={PAD.top} y2={PAD.top + plotHeight} className="stroke-slate-300 dark:stroke-slate-600" strokeWidth={1} /> : null}
          <path d={path} fill="none" stroke={LINE} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {coords.map(({ entry, cx, cy }, index) => (
            <g key={entry.id}>
              <circle cx={cx} cy={cy} r={active === index ? 6 : 4} fill={LINE} strokeWidth={2} className="stroke-white dark:stroke-slate-900" />
              <circle
                cx={cx}
                cy={cy}
                r={14}
                fill="transparent"
                tabIndex={0}
                aria-label={`${xLabel(entry)}: ${entry[metric]} ${unit}`}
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
