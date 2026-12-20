// Connect bass: how you play → allow the microphone → play the open E string.
import { useState } from 'react'
import { listInputs, unlockAudio, type Mic } from '../audio/mic'
import { centsOff, noteName, type Instrument } from '../theory'
import { Button, CheckIcon, CloseIcon, LevelMeter, NoteName, Progress, useClicks } from './bits'

type Props = {
  instrument: Instrument
  mic: Mic
  deviceId: string
  onClose: () => void
  onDone: (deviceId: string) => void
}

type Step = 'how' | 'allow' | 'tune'

const IN_TUNE_CENTS = 10

export function Setup({ instrument, mic, deviceId: savedDevice, onClose, onDone }: Props) {
  const [step, setStep] = useState<Step>('how')
  const clicks = useClicks()
  const [cable, setCable] = useState(false)
  const [deviceId, setDeviceId] = useState(savedDevice)
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([])
  const openE = instrument.tuning[0] ?? 28

  async function allow(device = deviceId) {
    unlockAudio() // inside the click
    if (await mic.start(device)) {
      setStep('tune')
      // Labels are readable only after permission, so the list is fetched now.
      if (cable) setInputs(await listInputs().catch(() => []))
    }
  }

  const stepIndex = { how: 0, allow: 1, tune: 2 }[step]
  const midi = mic.reading?.midi ?? null
  const near = midi !== null && Math.round(midi) === openE ? centsOff(midi) : null
  const inTune = near !== null && Math.abs(near) <= IN_TUNE_CENTS

  return (
    <main className="screen setup">
      <div className="topbar">
        <button type="button" className="icon-btn" aria-label="Close and go back to the lesson" onClick={onClose}>
          <CloseIcon />
        </button>
        <Progress done={stepIndex} current={stepIndex} total={3} label="Connect your bass" />
        <span className="mono muted">{stepIndex + 1}/3</span>
      </div>

      {step === 'how' && (
        <>
          <header className="setup-intro">
            <p className="mono muted">CONNECT YOUR BASS</p>
            <h1>How do you play?</h1>
          </header>
          <div className="choices setup-body" role="radiogroup" aria-label="How do you play?">
            {[
              { value: false, title: 'Out loud', text: 'Amp or acoustic bass. This device’s microphone listens. Keep it within 1–2 m of the amp.' },
              { value: true, title: 'Cable', text: 'Into an audio interface. The cleanest signal. Plug the interface into this device first.' },
            ].map((c) => (
              <button key={c.title} type="button" role="radio" aria-checked={cable === c.value} className={`choice${cable === c.value ? ' on' : ''}`} onClick={() => setCable(c.value)}>
                <span className="radio">{cable === c.value && <CheckIcon />}</span>
                <span>
                  <strong>{c.title}</strong>
                  <span className="muted small">{c.text}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="actions bottom">
            <Button onClick={() => setStep('allow')}>Continue</Button>
            <Button kind="tertiary" onClick={onClose}>
              Back to lesson
            </Button>
          </div>
        </>
      )}

      {step === 'allow' && (
        <>
          <header className="setup-intro">
            <p className="mono muted">CONNECT YOUR BASS</p>
            <h1>{mic.status === 'blocked' ? 'The microphone is blocked' : 'Let the app hear your bass'}</h1>
            <p className="muted">
              {mic.status === 'blocked'
                ? 'Allow the microphone for this site in your browser’s settings, then try again.'
                : mic.status === 'unavailable'
                  ? `This browser can’t use a microphone here. Try another browser, or go back to the lesson and ${clicks ? 'click' : 'tap'}.`
                  : 'Fretboard Coach listens only while you practise. Nothing is recorded or sent anywhere.'}
            </p>
          </header>
          {mic.status !== 'blocked' && mic.status !== 'unavailable' && (
            <section className="card setup-body">
              <p className="mono muted">YOUR BROWSER WILL ASK</p>
              <p>Allow “{location.host}” to use the microphone?</p>
            </section>
          )}
          <div className="actions bottom">
            <Button onClick={() => void allow()}>{mic.status === 'blocked' ? 'Try again' : 'Allow microphone'}</Button>
            <Button kind="tertiary" onClick={onClose}>
              Back to lesson
            </Button>
          </div>
        </>
      )}

      {step === 'tune' && (
        <>
          <section className="note-card setup-intro">
            <p className="muted">Play</p>
            <p className="note">
              <NoteName name={noteName(openE)} />
            </p>
            <p className="muted">open string, no fingers</p>
          </section>
          <div className="setup-body tune">
          {cable && inputs.length > 1 && (
            <label className="field">
              <span className="mono muted">INPUT</span>
              <select
                value={deviceId}
                onChange={(e) => {
                  setDeviceId(e.target.value)
                  void allow(e.target.value)
                }}
              >
                {inputs.map((d, i) => (
                  <option key={d.deviceId || i} value={d.deviceId}>
                    {d.label || `Input ${i + 1}`}
                  </option>
                ))}
              </select>
            </label>
          )}
          <LevelMeter level={mic.reading?.level ?? 0} />
          <div className="tuner" aria-hidden="true">
            <span className="tuner-track">
              <span className="tuner-zone" />
              {near !== null && <span className="tuner-needle" style={{ left: `${50 + near}%` }} />}
            </span>
            <span className="tuner-labels mono muted">
              <span>LOW</span>
              <span>IN TUNE</span>
              <span>HIGH</span>
            </span>
          </div>
          <div className="feedback" role="status" aria-live="polite">
            <p className="mono">
              {midi === null ? 'PLAY THE OPEN E STRING' : near === null ? `HEARD ${noteName(Math.round(midi))} · PLAY THE OPEN E` : inTune ? 'E IN TUNE' : `HEARD E · A LITTLE ${near < 0 ? 'LOW' : 'HIGH'}`}
            </p>
            {near !== null && (
              <p className="sentence">{inTune ? 'Sounds good. You’re ready.' : near < 0 ? 'Tighten the string a bit and play it again.' : 'Loosen the string a bit and play it again.'}</p>
            )}
          </div>
          </div>
          <div className="actions bottom">
            <Button kind={inTune ? 'primary' : 'secondary'} onClick={() => onDone(deviceId)}>
              {inTune ? 'Start playing' : 'Continue anyway'}
            </Button>
          </div>
        </>
      )}
    </main>
  )
}
