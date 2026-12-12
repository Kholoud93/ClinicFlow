import { useSyncExternalStore } from 'react'

/** Chrome and Edge's install offer; not in TypeScript's DOM types yet. */
type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

let installPrompt: InstallPromptEvent | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((listener) => listener())

/** Starts the service worker (production builds only) and listens for the browser's install offer. */
export function startPwa() {
  if (typeof window === 'undefined') return
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    installPrompt = event as InstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    installPrompt = null
    notify()
  })
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined)
    })
  }
}

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

/** iPhone and iPad Safari: no install offer, the app is added from the Share menu. */
const isAppleMobile = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * How this device can install the app: 'prompt' (the browser's own dialog),
 * 'apple' (steps from Safari's Share menu) or null (installed already, or not offered).
 */
export function useInstallApp() {
  const prompt = useSyncExternalStore(subscribe, () => installPrompt, () => null)
  const mode: 'prompt' | 'apple' | null = isStandalone() ? null : prompt ? 'prompt' : isAppleMobile() ? 'apple' : null
  const install = async () => {
    if (!installPrompt) return
    await installPrompt.prompt()
    await installPrompt.userChoice
    installPrompt = null
    notify()
  }
  return { mode, install }
}

const subscribeOnline = (listener: () => void) => {
  window.addEventListener('online', listener)
  window.addEventListener('offline', listener)
  return () => {
    window.removeEventListener('online', listener)
    window.removeEventListener('offline', listener)
  }
}

/** Whether the device has a network connection. */
export function useOnline() {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true)
}

/* ---------- Notices on the device (Web Push) ---------- */

const pushListeners = new Set<() => void>()
const pushChanged = () => pushListeners.forEach((listener) => listener())

export type PushState = 'unsupported' | 'install-first' | 'blocked' | 'off' | 'on'

let pushOn = false

const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

/** Where this device stands: can't do it, needs installing first (iPhone), blocked in settings, off or on. */
function pushState(): PushState {
  if (!pushSupported()) return isAppleMobile() && !isStandalone() ? 'install-first' : 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  return pushOn ? 'on' : 'off'
}

/** Reads whether this browser is already subscribed (after a reload, for example). */
async function refreshPush() {
  if (!pushSupported()) return
  const registration = await navigator.serviceWorker.getRegistration()
  pushOn = Boolean(await registration?.pushManager.getSubscription()) && Notification.permission === 'granted'
  pushChanged()
}

const base64ToBytes = (value: string) => {
  const padded = (value + '='.repeat((4 - (value.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0))
}

/** Asks for permission and registers this device for visit notices. Returns the new state. */
export async function enablePush(language: string): Promise<PushState> {
  if (!pushSupported()) return pushState()
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    pushChanged()
    return pushState()
  }
  const { api } = await import('./axios.ts')
  const registration = await navigator.serviceWorker.ready
  const key = (await api.get<{ data: { publicKey: string } }>('/push/key')).data.data.publicKey
  const subscription = (await registration.pushManager.getSubscription())
    ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ToBytes(key) })
  const json = subscription.toJSON()
  await api.post('/push/subscriptions', { endpoint: json.endpoint, keys: json.keys, language: language.startsWith('ar') ? 'ar' : 'en' })
  pushOn = true
  pushChanged()
  return pushState()
}

/** This browser's push subscription, if it gets notices. */
export async function pushSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null
  try {
    const registration = await navigator.serviceWorker.getRegistration()
    return (await registration?.pushManager.getSubscription()) ?? null
  } catch {
    return null
  }
}

/** Stops notices in this browser only; the server forgets the device on its own (logging out). */
export async function dropPushLocally(subscription: PushSubscription | null) {
  try {
    await subscription?.unsubscribe()
  } catch {
    // Already gone.
  } finally {
    pushOn = false
    pushChanged()
  }
}

/** Turns notices off on this device, while signed in. */
export async function disablePush() {
  const subscription = await pushSubscription()
  if (!subscription) return
  const { api } = await import('./axios.ts')
  await api.delete('/push/subscriptions', { data: { endpoint: subscription.endpoint } }).catch(() => undefined)
  await dropPushLocally(subscription)
}

export function usePushNotices() {
  return useSyncExternalStore(
    (listener) => {
      pushListeners.add(listener)
      if (pushListeners.size === 1) void refreshPush()
      return () => pushListeners.delete(listener)
    },
    pushState,
    () => 'unsupported' as PushState,
  )
}
