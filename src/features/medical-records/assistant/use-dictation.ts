import { useCallback, useEffect, useRef, useState } from 'react'

// The browser's built-in speech recognition (Chrome, Edge, Safari). It isn't in
// TypeScript's DOM types yet, so describe the parts we use.
type RecognitionResult = { isFinal: boolean; 0: { transcript: string } }
type RecognitionEvent = { resultIndex: number; results: ArrayLike<RecognitionResult> }
type Recognition = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: RecognitionEvent) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}
type RecognitionConstructor = new () => Recognition

function recognitionClass(): RecognitionConstructor | null {
  if (typeof window === 'undefined') return null
  const scope = window as unknown as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor }
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null
}

/**
 * Turns speech into text while `listening`. Final phrases go to `onText`;
 * `interim` shows what is being heard right now.
 */
export function useDictation(onText: (text: string) => void, lang = 'ar-EG') {
  const supported = recognitionClass() !== null
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState('')
  const recognition = useRef<Recognition | null>(null)
  const wanted = useRef(false)
  const onTextRef = useRef(onText)
  useEffect(() => {
    onTextRef.current = onText
  }, [onText])

  const stop = useCallback(() => {
    wanted.current = false
    recognition.current?.stop()
    setListening(false)
    setInterim('')
  }, [])

  const start = useCallback(() => {
    const Recognition = recognitionClass()
    if (!Recognition) return
    setError('')
    const instance = new Recognition()
    instance.lang = lang
    instance.continuous = true
    instance.interimResults = true
    instance.onresult = (event) => {
      let heard = ''
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index]
        if (result.isFinal) onTextRef.current(result[0].transcript.trim())
        else heard += result[0].transcript
      }
      setInterim(heard)
    }
    instance.onerror = (event) => {
      // 'no-speech' just means a pause; the browser restarts below.
      if (event.error !== 'no-speech' && event.error !== 'aborted') {
        setError(event.error)
        wanted.current = false
      }
    }
    // Browsers stop after a silence: carry on until the doctor presses stop.
    instance.onend = () => {
      if (wanted.current) {
        try {
          instance.start()
          return
        } catch {
          wanted.current = false
        }
      }
      setListening(false)
      setInterim('')
    }
    recognition.current = instance
    wanted.current = true
    instance.start()
    setListening(true)
  }, [lang])

  useEffect(() => () => {
    wanted.current = false
    recognition.current?.stop()
  }, [])

  return { supported, listening, interim, error, start, stop }
}
