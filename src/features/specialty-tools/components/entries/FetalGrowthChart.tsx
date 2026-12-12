import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FETAL_MAX_WEEK, FETAL_MIN_WEEK, FETAL_PERCENTILES, fetalPercentile, formatFetalPercentile, percentileWeight } from '../../fetal-growth.ts'

const LINE = '#0d9488'
const HEIGHT = 220
const PAD = { top: 16, right: 48, bottom: 30, left: 16 }

export type FetalPoint = { id: string; weeks: number; grams: number; label: string }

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

/** Estimated fetal weight by gestational week over the Hadlock 10th–90th percentile band. */
export function FetalGrowthChart({ points }: { points: FetalPoint[] }) {
  const { t, i18n } = useTranslation()
  const [ref, width] = useWidth<HTMLDivElement>()
  const [active, setActive] = useState<number | null>(null)
  const shown = points.filter((point) => point.weeks >= FETAL_MIN_WEEK && point.weeks <= FETAL_MAX_WEEK)
  if (!shown.length) return null

  const weeks = shown.map((point) => point.weeks)
  const first = Math.max(FETAL_MIN_WEEK, Math.floor(Math.min(...weeks)) - 2)
  const last = Math.min(FETAL_MAX_WEEK, Math.max(Math.ceil(Math.max(...weeks)) + 2, first + 8))
  const steps = Array.from({ length: (last - first) * 2 + 1 }, (_, index) => first + index / 2)
  const curves = FETAL_PERCENTILES.map((p) => ({ p, points: steps.map((week) => ({ week, grams: percentileWeight(p, week) })) }))
  const values = [...shown.map((point) => point.grams), ...curves.flatMap((curve) => curve.points.map((point) => point.grams))]
  const raw = (Math.max(...values) - Math.min(...values)) / 4
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * magnitude).find((value) => value >= raw) ?? raw
  const yMin = Math.max(0, Math.floor(Math.min(...values) / step) * step)
  const yMax = Math.ceil(Math.max(...values) / step) * step
  const yTicks: number[] = []
  for (let value = yMin; value <= yMax + step / 1000; value += step) yTicks.push(Math.round(value))

  const plotWidth = Math.max(width - PAD.left - PAD.right, 1)
  const plotHeight = HEIGHT - PAD.top - PAD.bottom
  const x = (week: number) => PAD.left + ((week - first) / (last - first)) * plotWidth
  const y = (grams: number) => PAD.top + plotHeight - ((grams - yMin) / (yMax - yMin || 1)) * plotHeight
  const curvePath = (index: number) => curves[index].points.map((point, i) => `${i === 0 ? 'M' : 'L'}${x(point.week)},${y(point.grams)}`).join(' ')
  const band = `${curvePath(0)} ${[...curves[2].points].reverse().map((point) => `L${x(point.week)},${y(point.grams)}`).join(' ')} Z`
  const coords = shown.map((point) => ({ point, cx: x(point.weeks), cy: y(point.grams) }))
  const path = coords.map(({ cx, cy }, index) => `${index === 0 ? 'M' : 'L'}${cx},${cy}`).join(' ')
  const current = active !== null ? coords[active] : null
  const percentile = current ? fetalPercentile(current.point.weeks, current.point.grams) : null
  const rtl = i18n.dir() === 'rtl'
  const weekTicks = Array.from({ length: last - first + 1 }, (_, index) => first + index).filter((week) => week % 2 === 0)

  return (
    <div ref={ref} dir="ltr" className="relative w-full">
      {current ? (
        <div dir={rtl ? 'rtl' : 'ltr'} className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-xs text-white shadow dark:bg-slate-100 dark:text-slate-900" style={{ left: current.cx }}>
          <span className="font-semibold tabular-nums">{current.point.grams} {t('tools.pregnancy.grams')}</span> · {current.point.label}
          {percentile != null ? <> · {t('tools.growth.percentile', { value: formatFetalPercentile(percentile) })}</> : null}
        </div>
      ) : null}
      {width > 0 ? (
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={t('tools.pregnancy.chartLabel')}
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
          {weekTicks.map((week) => (
            <text key={week} x={x(week)} y={HEIGHT - 8} textAnchor="middle" className="fill-slate-500 text-[11px] tabular-nums dark:fill-slate-400">{week}</text>
          ))}
          <g aria-hidden>
            <path d={band} className="fill-teal-500/15 dark:fill-teal-400/15" />
            {curves.map((curve, index) => (
              <path key={curve.p} d={curvePath(index)} fill="none" strokeWidth={1} strokeDasharray={curve.p === 50 ? undefined : '3 3'} className={curve.p === 50 ? 'stroke-teal-600/50' : 'stroke-teal-600/30'} />
            ))}
            {curves.map((curve) => {
              const end = curve.points[curve.points.length - 1]
              return (
                <text key={curve.p} x={x(end.week) - 3} y={y(end.grams) - 3} textAnchor="end" className="fill-teal-700/70 text-[9px] tabular-nums dark:fill-teal-300/70">{curve.p}</text>
              )
            })}
          </g>
          {current ? <line x1={current.cx} x2={current.cx} y1={PAD.top} y2={PAD.top + plotHeight} className="stroke-slate-300 dark:stroke-slate-600" strokeWidth={1} /> : null}
          <path d={path} fill="none" stroke={LINE} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {coords.map(({ point, cx, cy }, index) => (
            <g key={point.id}>
              <circle cx={cx} cy={cy} r={active === index ? 6 : 4} fill={LINE} strokeWidth={2} className="stroke-white dark:stroke-slate-900" />
              <circle cx={cx} cy={cy} r={14} fill="transparent" tabIndex={0} aria-label={`${point.label}: ${point.grams} ${t('tools.pregnancy.grams')}`} className="cursor-pointer outline-none" onFocus={() => setActive(index)} onBlur={() => setActive(null)} />
            </g>
          ))}
        </svg>
      ) : null}
      <p className="mt-1 text-xs text-slate-500" dir={rtl ? 'rtl' : 'ltr'}>{t('tools.pregnancy.chartNote')}</p>
    </div>
  )
}
