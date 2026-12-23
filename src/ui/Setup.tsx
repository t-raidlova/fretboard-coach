// Connect the instrument: how you play → allow the microphone → play the lowest open string.
import { useState } from 'react'
import { listInputs, unlockAudio, type Mic, type MicStatus } from '../audio/mic'
import { stringName, stringSide } from '../copy'
import { centsOff, noteName, type Instrument } from '../theory'
import { Button, CheckIcon, CloseIcon, LevelMeter, Text, Progress, useClicks, useScreenFocus } from './bits'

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
  useScreenFocus(step)
  const [cable, setCable] = useState(false)
  const [deviceId, setDeviceId] = useState(savedDevice)
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([])
  const { word } = instrument
  const open = instrument.tuning[0] ?? 28
  const openName = noteName(open)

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
  const near = midi !== null && Math.round(midi) === open ? centsOff(midi) : null
  const inTune = near !== null && Math.abs(near) <= IN_TUNE_CENTS

  // What the allow step says: asking, or why it didn't work.
  const problems: Partial<Record<MicStatus, { title: string; text: string }>> = {
    blocked: { title: 'The microphone is blocked', text: 'Open this site’s settings from the icon next to the web address, allow the microphone, then try again.' },
    unavailable: {
      title: 'No microphone found',
      text: `Plug in a microphone or an audio interface and try again. Or go back to the lesson and ${clicks ? 'click' : 'tap'} the frets.`,
    },
  }
  const problem = problems[mic.status]

  const label = <p className="mono muted">CONNECT YOUR {word.toUpperCase()}</p>
  const back = (
    <Button kind="tertiary" onClick={onClose}>
      Back to lesson
    </Button>
  )

  return (
    <main className="screen setup">
      <div className="topbar">
        <button type="button" className="icon-btn" aria-label="Close and go back to the lesson" onClick={onClose}>
          <CloseIcon />
        </button>
        <Progress done={stepIndex} current={stepIndex} total={3} label={`Connect your ${word}`} />
        <span className="mono muted">{stepIndex + 1}/3</span>
      </div>

      {step === 'how' && (
        <>
          <header className="setup-intro">
            {label}
            <h1>How do you play?</h1>
          </header>
          <fieldset className="choices setup-body">
            <legend className="sr-only">How do you play?</legend>
            {[
              { value: true, title: 'Cable', text: 'Into an audio interface. The cleanest signal. Plug the interface into this device first.' },
              { value: false, title: 'Out loud', text: `Amp or acoustic ${word}. This device’s microphone listens. Keep it within 1–2 m of the amp.` },
            ].map((c) => (
              <label key={c.title} className={`choice${cable === c.value ? ' on' : ''}`}>
                <input type="radio" name="how" className="sr-only" checked={cable === c.value} onChange={() => setCable(c.value)} />
                <span className="radio">{cable === c.value && <CheckIcon />}</span>
                <span>
                  <strong>{c.title}</strong>
                  <span className="muted small">{c.text}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <div className="actions bottom">
            <Button onClick={() => setStep('allow')}>Continue</Button>
            {back}
          </div>
        </>
      )}

      {step === 'allow' && (
        <>
          <header className="setup-intro">
            {label}
            <h1>{problem?.title ?? `Let the app hear your ${word}`}</h1>
            <p className="muted">{problem?.text ?? 'Fretboard Coach listens only while you practise. Nothing is recorded or sent anywhere.'}</p>
          </header>
          {!problem && (
            <section className="card setup-body">
              <p className="mono muted">YOUR BROWSER WILL ASK</p>
              <p>Allow “{location.host}” to use the microphone?</p>
            </section>
          )}
          <div className="actions bottom">
            <Button onClick={() => void allow()}>{problem ? 'Try again' : 'Allow microphone'}</Button>
            {back}
          </div>
        </>
      )}

      {step === 'tune' && (
        <>
          <section className="note-card setup-intro">
            <h1 className="sr-only">Tune your {word}</h1>
            <p className="muted">Play</p>
            <p className="note">
              <Text>{openName}</Text>
            </p>
            <p className="muted">open {stringSide(instrument, 0)}string, no fingers</p>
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
              {!inTune && (
                <p className="mono">
                  {midi === null ? `PLAY THE OPEN ${stringName(instrument, 0).toUpperCase()}` : near === null ? `HEARD ${noteName(Math.round(midi))} · PLAY THE OPEN ${stringSide(instrument, 0).toUpperCase()}${openName}` : `HEARD ${openName} · A LITTLE ${near < 0 ? 'LOW' : 'HIGH'}`}
                </p>
              )}
              {near !== null && (
                <p className="sentence">{inTune ? `${openName} is in tune. You’re ready.` : near < 0 ? 'Tighten the string a bit and play it again.' : 'Loosen the string a bit and play it again.'}</p>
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
