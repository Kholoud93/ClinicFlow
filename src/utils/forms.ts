import type { TFunction } from 'i18next'

export function fieldError(translate: TFunction, message?: string) {
  if (!message) {
    return undefined
  }

  return translate(`validation.${message}`)
}
