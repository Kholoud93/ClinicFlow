import type { CSSProperties } from 'react'
import type { PadLayout, PadPoint, PrescriptionItem } from '../../../types/prescription.types.ts'
import { cn } from '../../../utils/cn.ts'

export type PadValues = {
  name: string
  date: string
  diagnosis: string
  notes: string
  items: PrescriptionItem[]
}

type PadSheetProps = {
  background: string
  layout: PadLayout
  values: PadValues
  signature?: string
  id?: string
  className?: string
}

/** Text sits on the pad's printed line: its bottom edge at the point, up to the page's right margin. */
function lineStyle(point: PadPoint): CSSProperties {
  return { left: `${point.x}%`, top: `${point.y}%`, maxWidth: `${Math.max(10, 93 - point.x)}%`, transform: 'translateY(-100%)' }
}

/** Notes longer than the pad's one line go under the medicines instead. */
const SHORT_NOTES = 60

/**
 * A prescription written on the clinic's own pad. The pad image is shown whole,
 * never cropped, and every value is placed in percent of it, so the screen and
 * the printed A4 page look the same.
 */
export function PadSheet({ background, layout, values, signature, id, className }: PadSheetProps) {
  const field = 'absolute truncate whitespace-nowrap pb-[0.3cqw] font-medium leading-tight'
  const notes = values.notes.trim()
  const shortNotes = notes.length <= SHORT_NOTES && !notes.includes('\n')
  return (
    <article id={id} className={cn('rx-pad relative mx-auto w-full max-w-3xl overflow-hidden bg-white text-slate-900 shadow-sm ring-1 ring-slate-200 print:max-w-none print:shadow-none print:ring-0', className)}>
      {/* Only while a pad is on screen: print it on a whole A4 page with no margins. */}
      <style>{'@page { size: A4; margin: 0; }'}</style>
      <img src={background} alt="" className="block h-auto w-full select-none" draggable={false} />
      <div className="absolute inset-0 text-[1.9cqw]">
        <p dir="auto" className={field} style={lineStyle(layout.name)}>{values.name}</p>
        <p dir="ltr" className={field} style={lineStyle(layout.date)}>{values.date}</p>
        <p dir="auto" className={field} style={lineStyle(layout.diagnosis)}>{values.diagnosis}</p>
        {shortNotes ? <p dir="auto" className={field} style={lineStyle(layout.notes)}>{notes}</p> : null}
        <div className="absolute" style={{ left: `${layout.body.x}%`, top: `${layout.body.y}%`, width: `${layout.body.w}%`, minHeight: `${layout.body.h}%` }}>
          <p dir="ltr" className="text-[3.2cqw] font-semibold leading-none">℞</p>
          <ol className="mt-[1.8cqw] space-y-[2cqw]">
            {values.items.map((item, index) => (
              <li key={`${item.drugName}-${index}`}>
                <p dir="ltr" className="text-[2.3cqw] font-semibold">
                  {index + 1}. {[item.drugName, item.strength, item.form].filter(Boolean).join(' ')}
                </p>
                <p dir="auto" className="text-[2cqw]">{[item.dose, item.frequency, item.duration].filter(Boolean).join(' · ')}</p>
                {item.instructions ? <p dir="auto" className="text-[2cqw]">{item.instructions}</p> : null}
              </li>
            ))}
          </ol>
          {notes && !shortNotes ? <p dir="auto" className="mt-[2cqw] whitespace-pre-line text-[1.7cqw]">{notes}</p> : null}
        </div>
        {signature ? (
          <img
            src={signature}
            alt=""
            className="absolute h-auto select-none mix-blend-multiply"
            draggable={false}
            style={{ left: `${layout.signature.x}%`, top: `${layout.signature.y}%`, width: `${layout.signature.w}%` }}
          />
        ) : null}
      </div>
    </article>
  )
}
