import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { measureDefinitions, type MeasureId, type MeasureResponse } from '../../../types/measure.types.ts'
import { formatDate, parseDateOnly } from '../../../utils/formatDate.ts'

// Validated against light and dark card surfaces (lightness band, chroma, 3:1 contrast).
const LINE = '#0d9488'
const HEIGHT = 200
const PAD = { top: 16, right: 40, bottom: 28, left: 12 }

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

/**
 * Score over time for one questionnaire. Severity cut-offs are hairlines
 * labelled with their band, so the y-axis reads as clinical meaning.
 */
export function MeasureTrendChart({ measure, responses }: { measure: MeasureId; responses: MeasureResponse[] }) {
  const { t, i18n } = useTranslation()
  const [ref, width] = useWidth<HTMLDivElement>()
  const [active, setActive] = useState<number | null>(null)
  const definition = measureDefinitions[measure]
  const rtl = i18n.dir() === 'rtl'
  const points = [...responses].sort((a, b) => a.takenOn.localeCompare(b.takenOn))

  // Band names sit in a gutter on the left, so points never land on them.
  const gutter = Math.min(
    Math.max(...definition.bands.slice(1).map(([, band]) => t(`measures.severity.${band}`).length)) * 6 + 12,
    120,
  )
  const plotWidth = Math.max(width - PAD.left - PAD.right, 1)
  const dataLeft = PAD.left + gutter
  const dataWidth = Math.max(plotWidth - gutter, 1)
  const plotHeight = HEIGHT - PAD.top - PAD.bottom
  const times = points.map((item) => parseDateOnly(item.takenOn).getTime())
  const first = Math.min(...times)
  const last = Math.max(...times)
  const INSET = 12
  const x = (time: number) =>
    dataLeft + (last === first ? dataWidth / 2 : INSET + ((time - first) / (last - first)) * (dataWidth - INSET * 2))
  const y = (score: number) => PAD.top + plotHeight - (score / definition.maxScore) * plotHeight
  const coords = points.map((item, index) => ({ item, cx: x(times[index]), cy: y(item.score) }))
  const path = coords.map(({ cx, cy }, index) => `${index === 0 ? 'M' : 'L'}${cx},${cy}`).join(' ')
  const current = active !== null ? coords[active] : null
  const end = coords.at(-1)

  function nearest(clientX: number, rect: DOMRect) {
    const position = clientX - rect.left
    let best = 0
    coords.forEach(({ cx }, index) => {
      if (Math.abs(cx - position) < Math.abs(coords[best].cx - position)) best = index
    })
    setActive(best)
  }

  return (
    <div ref={ref} dir="ltr" className="relative w-full">
      {width > 0 && points.length > 0 ? (
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={t('measures.chartLabel', { measure: t(`measures.${measure}.name`) })}
          onPointerMove={(event) => nearest(event.clientX, event.currentTarget.getBoundingClientRect())}
          onPointerLeave={() => setActive(null)}
        >
          {/* Severity cut-offs, plus the top of the scale. */}
          {[...definition.bands.slice(1).map(([from]) => from), definition.maxScore].map((from) => (
            <g key={from}>
              <line x1={PAD.left} x2={PAD.left + plotWidth} y1={y(from)} y2={y(from)} className="stroke-slate-200 dark:stroke-slate-700" strokeWidth={1} />
              <text x={PAD.left + plotWidth + 6} y={y(from) + 4} className="fill-slate-500 text-[11px] tabular-nums dark:fill-slate-400">{from}</text>
            </g>
          ))}
          <line x1={PAD.left} x2={PAD.left + plotWidth} y1={y(0)} y2={y(0)} className="stroke-slate-300 dark:stroke-slate-600" strokeWidth={1} />
          <text x={PAD.left + plotWidth + 6} y={y(0) + 4} className="fill-slate-500 text-[11px] dark:fill-slate-400">0</text>

          {/* First and last dates only; the tooltip and history list carry the rest. */}
          {coords.length > 0 ? (
            <text x={coords[0].cx} y={HEIGHT - 8} textAnchor={coords.length === 1 ? 'middle' : 'start'} className="fill-slate-500 text-[11px] dark:fill-slate-400">
              {formatDate(points[0].takenOn, i18n.language)}
            </text>
          ) : null}
          {coords.length > 1 && end ? (
            <text x={end.cx} y={HEIGHT - 8} textAnchor="end" className="fill-slate-500 text-[11px] dark:fill-slate-400">
              {formatDate(end.item.takenOn, i18n.language)}
            </text>
          ) : null}

          {current ? (
            <line x1={current.cx} x2={current.cx} y1={PAD.top} y2={PAD.top + plotHeight} className="stroke-slate-300 dark:stroke-slate-600" strokeWidth={1} />
          ) : null}
          <path d={path} fill="none" stroke={LINE} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {/* Band names go above the line (with a halo) but below the points. */}
          {definition.bands.slice(1).map(([from, band]) => (
            <text
              key={`label-${from}`}
              x={PAD.left + 2}
              y={y(from) - 4}
              // Left-aligned in both directions: 'end' is the left edge for right-to-left text.
              direction={rtl ? 'rtl' : 'ltr'}
              textAnchor={rtl ? 'end' : 'start'}
              // A halo in the card colour keeps the label readable where the line crosses it.
              paintOrder="stroke"
              strokeWidth={4}
              strokeLinejoin="round"
              className="fill-slate-500 stroke-white text-[11px] dark:fill-slate-400 dark:stroke-slate-900"
            >
              {t(`measures.severity.${band}`)}
            </text>
          ))}
          {coords.map(({ item, cx, cy }, index) => (
            <g key={item.id}>
              <circle
                cx={cx}
                cy={cy}
                r={active === index ? 6 : 4}
                fill={LINE}
                strokeWidth={2}
                className="stroke-white dark:stroke-slate-900"
              />
              {/* Larger, invisible hit target that can also take keyboard focus. */}
              <circle
                cx={cx}
                cy={cy}
                r={14}
                fill="transparent"
                tabIndex={0}
                aria-label={`${formatDate(item.takenOn, i18n.language)}: ${item.score} – ${t(`measures.severity.${item.severity}`)}`}
                className="cursor-pointer outline-none"
                onFocus={() => setActive(index)}
                onBlur={() => setActive(null)}
              />
            </g>
          ))}
          {end && active === null ? (
            <text x={end.cx} y={end.cy - 10} textAnchor={coords.length === 1 ? 'middle' : 'end'} className="fill-slate-900 text-xs font-semibold dark:fill-slate-50">
              {end.item.score}
            </text>
          ) : null}
        </svg>
      ) : null}
      {current ? (
        <div
          role="status"
          className="pointer-events-none absolute z-10 min-w-36 -translate-x-1/2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-800"
          style={{
            left: Math.min(Math.max(current.cx, 80), width - 80),
            top: Math.max(current.cy - 76, 0),
          }}
          dir={i18n.dir()}
        >
          <p className="text-slate-500 dark:text-slate-400">{formatDate(current.item.takenOn, i18n.language)}</p>
          <p className="mt-0.5 font-semibold text-slate-900 dark:text-slate-50">
            {current.item.score} / {definition.maxScore} · {t(`measures.severity.${current.item.severity}`)}
          </p>
          <p className="text-slate-500 dark:text-slate-400">{t(`measures.source.${current.item.source}`)}</p>
        </div>
      ) : null}
    </div>
  )
}
