// Listening to the instrument. The signal is analysed in the browser and never recorded,
// played back or sent anywhere.
import { useCallback, useEffect, useRef, useState } from 'react'
import { frequencyToMidi } from '../theory'
import { detectPitch, reduce, reduction, rms } from './pitch'

const BUFFER_SIZE = 4096 // at ~48 kHz: ~85 ms, more than two periods of a low B
const READ_INTERVAL = 40 // ms, ~25 readings a second

export type Reading = { midi: number | null; level: number } // midi is fractional: the distance to a whole number is the tuning error
export type MicStatus = 'off' | 'starting' | 'on' | 'blocked' | 'unavailable'

let context: AudioContext | null = null

// Browsers (iPhone especially) keep audio suspended unless it starts in a user gesture:
// call this in the click handler that leads to listening.
export function unlockAudio(): AudioContext {
  context ??= new AudioContext()
  if (context.state !== 'running') void context.resume() // suspended, or interrupted by a call on an iPhone
  return context
}

export async function listInputs(): Promise<MediaDeviceInfo[]> {
  const devices = await navigator.mediaDevices.enumerateDevices()
  return devices.filter((d) => d.kind === 'audioinput')
}

const failedAs = (e: unknown, ...names: string[]) => e instanceof DOMException && names.includes(e.name)
const release = (stream: MediaStream) => stream.getTracks().forEach((t) => t.stop())

// Nobody touches the screen while playing, so a phone would switch it off in the middle of a lesson.
// Returns a function that lets it sleep again. Does nothing where the browser can't do it.
function keepScreenOn(): () => void {
  let lock: WakeLockSentinel | undefined
  let stopped = false
  const request = async () => {
    if (document.visibilityState !== 'visible') return
    try {
      const l = await navigator.wakeLock.request('screen')
      if (stopped) void l.release()
      else lock = l
    } catch {
      // Not supported or refused (low battery): the lesson works all the same.
    }
  }
  void request()
  document.addEventListener('visibilitychange', request) // the browser drops the lock when the page is hidden
  return () => {
    stopped = true
    document.removeEventListener('visibilitychange', request)
    void lock?.release()
  }
}

export function useMic() {
  const [status, setStatus] = useState<MicStatus>('off')
  const [reading, setReading] = useState<Reading | null>(null)
  const stopRef = useRef<(() => void) | null>(null)
  const request = useRef(0) // only the latest start counts; stop cancels one still waiting for permission

  const stop = useCallback(() => {
    request.current++
    stopRef.current?.()
    stopRef.current = null
    setReading(null)
    setStatus('off')
  }, [])

  // True when listening, false when it can't, null when it was stopped or started again in the meantime.
  const start = useCallback(
    async (deviceId: string): Promise<boolean | null> => {
      const id = ++request.current
      stopRef.current?.()
      stopRef.current = null
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('unavailable')
        return false
      }
      setStatus('starting')
      const ctx = unlockAudio()
      try {
        // Voice processing distorts an instrument and can cut out low notes.
        const ask = (device?: string) =>
          navigator.mediaDevices.getUserMedia({
            audio: { deviceId: device ? { exact: device } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
          })
        const stream = await ask(deviceId).catch((e: unknown) => {
          // The input used last time is unplugged: take the default one.
          if (deviceId && failedAs(e, 'OverconstrainedError', 'NotFoundError')) return ask()
          throw e
        })
        if (id !== request.current) {
          release(stream)
          return null
        }
        const source = ctx.createMediaStreamSource(stream)
        const analyser = ctx.createAnalyser()
        const step = reduction(ctx.sampleRate)
        analyser.fftSize = BUFFER_SIZE * 2 ** Math.ceil(Math.log2(step)) // has to be a power of two
        source.connect(analyser) // analysed only, not connected to the speakers
        const buffer = new Float32Array(BUFFER_SIZE * step)
        const timer = setInterval(() => {
          // A call, Siri or another app paused the audio: show no signal rather than the last one, and go on as soon as it is allowed.
          if (ctx.state !== 'running') {
            setReading(null)
            ctx.resume().catch(() => {})
            return
          }
          analyser.getFloatTimeDomainData(buffer)
          const samples = reduce(buffer, step)
          const f = detectPitch(samples, ctx.sampleRate / step)
          setReading({ midi: f === null ? null : frequencyToMidi(f), level: rms(samples) })
        }, READ_INTERVAL)
        stopRef.current = () => {
          clearInterval(timer)
          source.disconnect()
          release(stream)
        }
        // Unplugged or taken away in the browser: say so instead of listening to nothing.
        stream.getTracks().forEach((t) => t.addEventListener('ended', stop))
        setStatus('on')
        return true
      } catch (e) {
        if (id !== request.current) return null
        setStatus(failedAs(e, 'NotAllowedError', 'SecurityError') ? 'blocked' : 'unavailable')
        return false
      }
    },
    [stop],
  )

  useEffect(() => (status === 'on' ? keepScreenOn() : undefined), [status])
  useEffect(() => stop, [stop]) // release the microphone when the app unmounts

  return { status, reading, start, stop }
}

export type Mic = ReturnType<typeof useMic>
