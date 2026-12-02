import type { TFunction } from 'i18next'

export function contentText(translate: TFunction, key: string, fallback: string): string {
  if (!key) {
    return fallback
  }

  return translate(key)
}
