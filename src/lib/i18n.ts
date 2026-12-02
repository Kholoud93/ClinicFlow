import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { ar } from '../locales/ar.ts'
import { en } from '../locales/en.ts'

const storageKey = 'clinicflow-language'

function storedLanguage() {
  const value = localStorage.getItem(storageKey)
  return value === 'ar' || value === 'en' ? value : 'en'
}

function applyLanguage(language: string) {
  document.documentElement.lang = language
  document.documentElement.dir = i18n.dir(language)
}

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ar: { translation: ar },
  },
  lng: storedLanguage(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  react: { useSuspense: false },
})

applyLanguage(i18n.language)

i18n.on('languageChanged', (language) => {
  localStorage.setItem(storageKey, language)
  applyLanguage(language)
})

export { i18n }
