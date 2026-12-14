import * as Dialog from '@radix-ui/react-dialog'
import { ArrowLeft, ArrowRight, ClipboardList, Phone, X } from 'lucide-react'
import { useState } from 'react'
import type { SiteScreeningInput } from '../../../types/screening.types.ts'
import { screeners, type Option, type Outcome, type Screener, type Text } from './screeners.ts'

type Props = {
  copy: (key: string, options?: Record<string, unknown>) => string
  language: string
  whatsappHref: string
  onBook: () => void
  onBookWithResult: (screening: SiteScreeningInput) => void
}

const levelTone = [
  'bg-[#eef6ec] text-[#2f5d2a] ring-[#cfe3c9]',
  'bg-[#fbf6ea] text-[#8a6914] ring-[#e6d7a8]',
  'bg-[#fdeee4] text-[#9a4a17] ring-[#f2cfb6]',
  'bg-[#fbe7e7] text-[#9b2c2c] ring-[#f0c4c4]',
]

/** Short self-tests on the clinic's site; answers never leave the visitor's browser. */
export function ScreenersSection({ copy, language, whatsappHref, onBook, onBookWithResult }: Props) {
  const ar = language.startsWith('ar')
  const say = (text: Text) => (ar ? text.ar : text.en)
  const [active, setActive] = useState<Screener | null>(null)

  return (
    <section id="tests" className="scroll-mt-24 mx-auto max-w-6xl px-4 py-16">
      <h2 className="text-3xl font-semibold text-[#1c1608]">{copy('testsTitle')}</h2>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#5c4a28]">{copy('testsLead')}</p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {screeners.map((screener) => (
          <article key={screener.id} className="tilt-card flex flex-col rounded-[1.75rem] bg-[#fffdf8] p-6 ring-1 ring-[#e6d7a8]">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#fbf6ea] text-[#a67c12]">
              <ClipboardList className="h-5 w-5" aria-hidden />
            </span>
            <h3 className="mt-4 text-lg font-semibold text-[#1c1608]">{say(screener.title)}</h3>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-[#5c4a28]">{say(screener.topic)}</p>
            <p className="mt-3 text-xs text-[#8a7650]">
              {copy('testsQuestions', { count: screener.questions.length })} · <bdi dir="ltr">{screener.instrument}</bdi>
            </p>
            <button
              type="button"
              className="mt-4 inline-flex self-start rounded-full bg-[#e6b422] px-4 py-2 text-sm font-semibold text-[#1c1608] transition hover:bg-[#f0cc4e]"
              onClick={() => setActive(screener)}
            >
              {copy('testsStart')}
            </button>
          </article>
        ))}
      </div>
      {active ? (
        <ScreenerDialog key={active.id} screener={active} ar={ar} copy={copy} whatsappHref={whatsappHref} onBook={() => { setActive(null); onBook() }} onBookWithResult={(result) => { setActive(null); onBookWithResult(result) }} onClose={() => setActive(null)} />
      ) : null}
    </section>
  )
}

function ScreenerDialog({ screener, ar, copy, whatsappHref, onBook, onBookWithResult, onClose }: {
  screener: Screener
  ar: boolean
  copy: Props['copy']
  whatsappHref: string
  onBook: () => void
  onBookWithResult: (screening: SiteScreeningInput) => void
  onClose: () => void
}) {
  const say = (text: Text) => (ar ? text.ar : text.en)
  const [answers, setAnswers] = useState<number[]>([])
  const [step, setStep] = useState(0)
  const question = screener.questions[step]
  const options: Option[] = question?.options ?? screener.options
  const gateClosed = screener.questions.some((item, index) => item.gate && answers[index] === 0)
  const finished = step >= screener.questions.length || gateClosed
  const outcome = finished ? screener.score(answers) : null
  const atRisk = Boolean(screener.safetyItem && (answers[screener.safetyItem - 1] ?? 0) > 0)
  const Back = ar ? ArrowRight : ArrowLeft

  function answer(value: number) {
    const next = [...answers.slice(0, step), value]
    setAnswers(next)
    setStep(step + 1)
  }

  /** The result as the visitor saw it, in their language, for their file. */
  function payload(result: Outcome): SiteScreeningInput {
    const asked = screener.questions.slice(0, answers.length)
    return {
      test: screener.id,
      instrument: screener.instrument,
      title: say(screener.title),
      score: result.score,
      max: result.max,
      band: say(result.band),
      level: result.level,
      answers,
      items: asked.map((item, index) => ({
        question: say(item.text),
        answer: say((item.options ?? screener.options).find((option) => option.value === answers[index])?.label ?? { ar: '—', en: '—' }),
      })),
    }
  }

  function restart() {
    setAnswers([])
    setStep(0)
  }

  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose() }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fade-in fixed inset-0 z-50 bg-[#1c1608]/60" />
        <Dialog.Content
          dir={ar ? 'rtl' : 'ltr'}
          className="hamza-site fade-in fixed top-1/2 left-1/2 z-50 max-h-[92vh] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[1.75rem] bg-[#fffdf8] p-6 text-[#1c1608] shadow-xl"
          style={{ colorScheme: 'light' }}
          aria-describedby={undefined}
        >
          <div className="flex items-start justify-between gap-4">
            <Dialog.Title className="text-xl font-semibold">{say(screener.title)}</Dialog.Title>
            <Dialog.Close className="rounded-full p-1.5 text-[#5c4a28] transition hover:bg-[#fbf6ea]" aria-label={copy('testsClose')}>
              <X className="h-5 w-5" />
            </Dialog.Close>
          </div>

          {!finished && question ? (
            <div className="mt-5">
              <div className="flex items-center gap-3 text-xs text-[#8a7650]">
                <span className="tabular-nums">{copy('testsProgress', { current: step + 1, total: screener.questions.length })}</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#f3e6c0]">
                  <span className="block h-full rounded-full bg-[#e6b422] transition-all" style={{ width: `${(step / screener.questions.length) * 100}%` }} />
                </span>
              </div>
              {!question.gate && !question.options ? <p className="mt-5 text-sm text-[#8a7650]">{say(screener.stem)}</p> : null}
              <p className="mt-2 text-lg leading-relaxed font-medium">{say(question.text)}</p>
              <div className="mt-5 grid gap-2">
                {(question.gate ? [...options].sort((a, b) => b.value - a.value) : options).map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`rounded-2xl border px-4 py-3 text-start text-sm font-medium transition ${answers[step] === option.value ? 'border-[#e6b422] bg-[#fbf6ea]' : 'border-[#e6d7a8] hover:border-[#e6b422] hover:bg-[#fbf6ea]'}`}
                    onClick={() => answer(option.value)}
                  >
                    {say(option.label)}
                  </button>
                ))}
              </div>
              {step > 0 ? (
                <button type="button" className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#8a6914]" onClick={() => setStep(step - 1)}>
                  <Back className="h-4 w-4" aria-hidden />
                  {copy('testsBack')}
                </button>
              ) : null}
            </div>
          ) : null}

          {outcome ? (
            <div className="mt-5 space-y-4">
              <div className={`rounded-2xl p-5 ring-1 ${levelTone[outcome.level]}`}>
                <p className="text-lg font-semibold">{say(outcome.band)}</p>
                {!outcome.ended ? (
                  <p className="mt-1 text-sm tabular-nums">{copy('testsScore', { score: outcome.score, max: outcome.max })}</p>
                ) : null}
              </div>
              {atRisk ? (
                <div className="rounded-2xl bg-[#1c1608] p-5 text-white">
                  <p className="font-semibold">{copy('testsCrisisTitle')}</p>
                  <p className="mt-2 text-sm leading-relaxed text-white/80">{copy('testsCrisisBody')}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <a href="tel:08008880700" className="inline-flex items-center gap-1.5 rounded-full bg-[#e6b422] px-4 py-2 text-sm font-semibold text-[#1c1608]">
                      <Phone className="h-4 w-4" aria-hidden />
                      <bdi dir="ltr">08008880700</bdi>
                    </a>
                    <a href="tel:123" className="inline-flex items-center gap-1.5 rounded-full border border-white/30 px-4 py-2 text-sm font-semibold">
                      <Phone className="h-4 w-4" aria-hidden />
                      {copy('testsEmergency')}
                    </a>
                  </div>
                </div>
              ) : null}
              <p className="text-xs leading-relaxed text-[#8a7650]">{copy('testsDisclaimer')}</p>
              <div className="flex flex-wrap gap-2">
                {!outcome.ended ? (
                  <button type="button" className="rounded-full bg-[#e6b422] px-4 py-2 text-sm font-semibold text-[#1c1608] transition hover:bg-[#f0cc4e]" onClick={() => onBookWithResult(payload(outcome))}>
                    {copy('testsBookWithResult')}
                  </button>
                ) : null}
                <button type="button" className={outcome.ended ? 'rounded-full bg-[#e6b422] px-4 py-2 text-sm font-semibold text-[#1c1608] transition hover:bg-[#f0cc4e]' : 'rounded-full border border-[#e6d7a8] px-4 py-2 text-sm font-semibold text-[#1c1608] transition hover:border-[#e6b422]'} onClick={onBook}>
                  {copy('testsBook')}
                </button>
                <a href={whatsappHref} target="_blank" rel="noreferrer" className="rounded-full border border-[#e6d7a8] px-4 py-2 text-sm font-semibold text-[#1c1608] transition hover:border-[#e6b422]">
                  {copy('testsWhatsapp')}
                </a>
                <button type="button" className="rounded-full px-4 py-2 text-sm font-medium text-[#8a6914]" onClick={restart}>
                  {copy('testsAgain')}
                </button>
              </div>
            </div>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
