import { Brain, MessagesSquare, Stethoscope } from 'lucide-react'
import type { Department } from '../../../types/department.types.ts'

export function DepartmentIcon({ department, className }: { department?: Department; className?: string }) {
  if (department === 'psychiatry') {
    return <Brain className={className} aria-hidden />
  }
  if (department === 'therapy') {
    return <MessagesSquare className={className} aria-hidden />
  }
  return <Stethoscope className={className} aria-hidden />
}
