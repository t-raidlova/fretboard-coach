// Listening to the bass. The signal is analysed in the browser and never recorded,
// played back or sent anywhere.
import { useCallback, useEffect, useRef, useState } from 'react'
import { frequencyToMidi } from '../theory'
import { detectPitch, rms } from './pitch'

const BUFFER_SIZE = 4096 // ~85 ms, two periods of low E
const READ_INTERVAL = 40 // ms, ~25 readings a second

export type Reading = { midi: number | null; level: number } // midi is fractional: the distance to a whole number is the tuning error
export type MicStatus = 'off' | 'starting' | 'on' | 'blocked' | 'unavailable'

let context: AudioContext | null = null

// Browsers (iPhone especially) keep audio suspended unless it starts in a user gesture:
// call this in the click handler that leads to listening.
export function unlockAudio(): AudioContext {
  context ??= new AudioContext()
  if (context.state === 'suspended') void context.resume()
  return context
}

export async function listInputs(): Promise<MediaDeviceInfo[]> {
  const devices = await navigator.mediaDevices.enumerateDevices()
  return devices.filter((d) => d.kind === 'audioinput')
}

export function useMic() {
  const [status, setStatus] = useState<MicStatus>('off')
  const [reading, setReading] = useState<Reading | null>(null)
  const stopRef = useRef<(() => void) | null>(null)

  const stop = useCallback(() => {
    stopRef.current?.()
    stopRef.current = null
    setReading(null)
    setStatus('off')
  }, [])

  const start = useCallback(
    async (deviceId: string): Promise<boolean> => {
      stopRef.current?.()
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('unavailable')
        return false
      }
      setStatus('starting')
      const ctx = unlockAudio()
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          // Voice processing distorts an instrument and can cut out low notes.
          audio: { deviceId: deviceId ? { exact: deviceId } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        })
        const source = ctx.createMediaStreamSource(stream)
        const analyser = ctx.createAnalyser()
        analyser.fftSize = BUFFER_SIZE
        source.connect(analyser) // analysed only, not connected to the speakers
        const buffer = new Float32Array(BUFFER_SIZE)
        const timer = setInterval(() => {
          analyser.getFloatTimeDomainData(buffer)
          const f = detectPitch(buffer, ctx.sampleRate)
          setReading({ midi: f === null ? null : frequencyToMidi(f), level: rms(buffer) })
        }, READ_INTERVAL)
        stopRef.current = () => {
          clearInterval(timer)
          source.disconnect()
          stream.getTracks().forEach((t) => t.stop())
        }
        setStatus('on')
        return true
      } catch (e) {
        setStatus(e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'blocked' : 'unavailable')
        return false
      }
    },
    [],
  )

  useEffect(() => () => stopRef.current?.(), []) // release the microphone when the app unmounts

  return { status, reading, start, stop }
}

export type Mic = ReturnType<typeof useMic>
