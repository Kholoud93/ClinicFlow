const STORAGE_KEY = 'clinicflow-notification-sound'

type AudioContextClass = typeof AudioContext
let context: AudioContext | null = null

function audioContext() {
  if (context) return context
  const Class = (window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextClass }).webkitAudioContext) as AudioContextClass | undefined
  if (!Class) return null
  context = new Class()
  return context
}

/**
 * Browsers only let a page play sound after the person has clicked or typed on it.
 * Resume the audio on the first interaction, so a later notice can ring.
 */
export function unlockNotificationSound() {
  const unlock = () => {
    void audioContext()?.resume().catch(() => {})
    window.removeEventListener('pointerdown', unlock)
    window.removeEventListener('keydown', unlock)
  }
  window.addEventListener('pointerdown', unlock)
  window.addEventListener('keydown', unlock)
  return unlock
}

export function notificationSoundOn() {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off'
  } catch {
    return true
  }
}

export function setNotificationSoundOn(on: boolean) {
  try {
    localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off')
  } catch {
    // The choice just won't be remembered on this device.
  }
}

/** A two-note "ding-dong", made in the browser so there is no audio file to load. */
export function playArrivalChime() {
  const ctx = audioContext()
  if (!ctx || ctx.state !== 'running') return
  const start = ctx.currentTime + 0.02
  const notes: Array<[number, number]> = [[880, 0], [659.25, 0.32]]
  for (const [frequency, offset] of notes) {
    const oscillator = ctx.createOscillator()
    const gain = ctx.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.value = frequency
    const at = start + offset
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(0.35, at + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.9)
    oscillator.connect(gain).connect(ctx.destination)
    oscillator.start(at)
    oscillator.stop(at + 0.95)
  }
}
