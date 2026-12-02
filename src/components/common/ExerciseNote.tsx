type ExerciseNoteProps = {
  title: string
  description: string
}

export function ExerciseNote({ title, description }: ExerciseNoteProps) {
  return (
    <div className="rounded-xl border border-dashed border-sky-300 bg-sky-50 px-4 py-3 text-sm dark:border-sky-800 dark:bg-sky-950/40">
      <p className="font-semibold text-sky-900 dark:text-sky-100">{title}</p>
      <p className="mt-1 text-sky-800 dark:text-sky-200">{description}</p>
    </div>
  )
}
