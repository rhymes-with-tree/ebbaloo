import type { ComponentChildren } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import {
  SOUNDS, colorNow, goOn, heartState, isLoading, isMissing, isPaused, isPlaying, nameOf, noiseName, resetSound, setBeats, setHeart, setNoise, setVolume, stopAll, toggle, useSound, volOf, type SoundId,
} from './sound'
import { Bar, Page, Panel, Stripes } from './ui'
import { setDim, useDim } from './dim'
import { loop } from './drops'
import { lockTheApp } from './lockApp'
import { RunPie } from './runPie'
import { canLock } from '../store'
import { playSong, shelf, songsOf } from './melodies'

const iPhone = () => typeof navigator !== 'undefined' && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1))

/** ♪ on every page. While something plays it becomes a small "now playing" pill. Tap to open the sounds. */
export function SoundButton({ dark }: { dark?: boolean }) {
  const { playing } = useSound()
  const [open, setOpen] = useState(false)
  const paused = isPaused()
  const label = paused ? '' : playing.length === 0 ? '' : playing.length === 1 ? nameOf(playing[0]) : `${playing.length} sounds`
  return (
    <>
      <RunPie />
      {paused && <button class="snd-paused" onClick={goOn}>Sound paused. Tap to go on</button>}
      <button class={`snd-btn${label ? ' on' : ''}${dark ? ' dark' : ''}`} onClick={() => setOpen(true)} aria-label={label ? `Sounds: ${label} playing` : 'Sounds'}>
        <img class="snd-bird" src={`${import.meta.env.BASE_URL}bird.svg`} alt="" />{label && <span class="snd-now">{label}</span>}
      </button>
      {open && <SoundPanel onClose={() => setOpen(false)} />}
    </>
  )
}

function PlayDot({ id, big }: { id: SoundId; big?: boolean }) {
  const on = isPlaying(id), loading = isLoading(id)
  return <button class={`play-dot${on ? ' on' : ''}${loading ? ' loading' : ''}${big ? ' big' : ''}`} onClick={() => toggle(id)} aria-label={`${on ? 'Stop' : 'Play'} ${nameOf(id)}${loading ? ', loading' : ''}`}>{loading ? '…' : on ? '■' : '▶'}</button>
}

/** Under a recording: that it's still on its way, or couldn't be had. */
function Arriving({ id }: { id: SoundId }) {
  return isLoading(id) ? <p class="snd-say" role="status">Loading</p>
    : isMissing(id) ? <p class="snd-say" role="alert">This one couldn't load. It needs the internet the first time. The ones above are made here and always work.</p> : null
}

export function Volume({ id }: { id: SoundId }) {
  return <input type="range" class="snd-range" min={0} max={100} value={Math.round(volOf(id) * 100)} aria-label={`${nameOf(id)} volume`}
    onInput={(e) => setVolume(id, Number(e.currentTarget.value) / 100)} />
}

function NoiseColor() {
  const c = colorNow()
  return (
    <div class="noise-color">
      <div class="noise-grad" />
      <input type="range" class="snd-range" min={0} max={100} value={c} aria-label="Noise color" onInput={(e) => setNoise({ color: Number(e.currentTarget.value) })} />
      <div class="noise-ends"><span>White</span><span>Pink</span><span>Brown</span><span>Deep</span></div>
    </div>
  )
}

/** Play, stop and mix the sounds without leaving the page. */
export function SoundPanel({ onClose }: { onClose: () => void }) {
  const { playing } = useSound()
  const [more, setMore] = useState<SoundId | null>(null)
  // Dark mode is here too, since the bird is on every page and Home may be far away on a bad day.
  const dark = useDim()
  return (
    <Panel title="Sounds" onClose={onClose}>
      {isPaused() && <button class="btn-solid wide snd-top-btn" style="--c:#4E7A80" onClick={goOn}>The sound was paused. Go on</button>}
      {playing.length > 0 && <button class="btn-solid wide snd-top-btn" style="--c:#4E7A80" onClick={stopAll}>Stop all</button>}
      <div class="snd-list" style="--c:#4E7A80">
        <BirdsongRow />
        {SOUNDS.map((s) => (
          <div key={s.id} class="snd-row">
            <div class="snd-top"><PlayDot id={s.id} /><span class="snd-name">{nameOf(s.id)}</span><Volume id={s.id} /></div>
            <Arriving id={s.id} />
            {s.id === 'noise' && <NoiseColor />}
            {(s.id === 'noise' || s.id === 'heartbeat' || s.id === 'binaural') && <>
              <button class="snd-more" aria-expanded={more === s.id} onClick={() => setMore(more === s.id ? null : s.id)}>{more === s.id ? 'Fewer options' : 'Options'}</button>
              {more === s.id && <div class="snd-more-body">{s.id === 'noise' ? <NoiseOptions /> : s.id === 'heartbeat' ? <HeartOptions /> : <BeatOptions />}
                <button class="sp-reset" onClick={() => resetSound(s.id)}>Reset</button></div>}
            </>}
          </div>
        ))}
      </div>
      {iPhone() && <p class="snd-say">No sound? Check that the phone isn't on silent.</p>}
      <p class="snd-say">If headphones come out or run down, a sound can carry on out loud. Ebbaloo can't always tell.</p>
      <label class="row check dark-row"><input type="checkbox" checked={dark} onChange={() => setDim(!dark)} /><span class="row-name">Dark mode</span></label>
      {canLock() && <button class="secondary snd-lock" onClick={() => { onClose(); lockTheApp() }}>Lock Ebbaloo</button>}
    </Panel>
  )
}

/**
 * Birdsong's loop, once there is one: it keeps playing on any page, so it can be stopped, started and turned down here,
 * and a saved melody can be picked to play while you do something else.
 */
function BirdsongRow() {
  const songs = shelf.opts ? songsOf(shelf.opts) : []
  if (!loop.notes.length && !songs.length) return null
  const on = isPlaying('birdsong')
  return (
    <div class="snd-row">
      <div class="snd-top">
        {loop.notes.length ? <PlayDot id="birdsong" /> : <span class="play-dot off" aria-hidden="true">▶</span>}
        <span class="snd-name">{nameOf('birdsong')}</span><Volume id="birdsong" />
      </div>
      {songs.length > 0 && (
        <select class="snd-song" value="" aria-label="Play a saved melody" onChange={(e) => {
          const s = songs.find((x) => x.id === e.currentTarget.value)
          if (s && shelf.opts) playSong(s, shelf.opts, shelf.save)
        }}>
          <option value="">{on ? 'Switch to a saved melody…' : 'Play a saved melody…'}</option>
          {songs.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      )}
    </div>
  )
}

/** The Listen list on Soothe and Play: play right here, or › for that sound's own page. */
export function HearList({ open }: { open: (id: SoundId) => void }) {
  useSound()
  return (
    <>
      <Bar>LISTEN</Bar>
      <Stripes cols={1} blocks={[SOUNDS.map((s) => (
        <div class="row" key={s.id}>
          <PlayDot id={s.id} />
          <button class="row-main" onClick={() => open(s.id)}><span class="row-name">{nameOf(s.id)}</span><span class="row-go" aria-hidden="true">›</span></button>
        </div>
      ))]} />
    </>
  )
}

/** One sound's page: big play button and volume; Noise adds color and options, Heartbeat its rate and ease-down. */
export function SoundPage({ id, back, extra }: { id: SoundId; back: () => void; extra?: ComponentChildren }) {
  useSound()
  const [opts, setOpts] = useState(false)
  return (
    <Page section="stim" title={id === 'noise' ? 'Noise' : nameOf(id)} onBack={back}>
      {id === 'binaural' && <div class="pg-sub">With headphones</div>}
      {id === 'heartbeat' ? <Heart /> : <div class="snd-center"><PlayDot id={id} big />{id === 'noise' && <div class="snd-big-name">{noiseName(colorNow())}</div>}<Arriving id={id} /></div>}
      <div class="snd-body">
        {id === 'noise' && <NoiseColor />}
        <Slider label="Volume" value={Math.round(volOf(id) * 100)} min={0} max={100} onInput={(v) => setVolume(id, v / 100)} />
        {id === 'noise' && <>
          <button class="snd-opts" onClick={() => setOpts(!opts)}>{opts ? 'Close' : 'Options'}</button>
          {opts && <NoiseOptions />}
        </>}
        {id === 'heartbeat' && <HeartOptions />}
        {id === 'binaural' && <BeatOptions />}
        <button class="sp-reset" onClick={() => resetSound(id)}>Reset</button>
        <Credit id={id} />
      </div>
      {extra}
    </Page>
  )
}

/** Who recorded a real sound, and its licence (they ask to be credited). */
function Credit({ id }: { id: SoundId }) {
  const c = SOUNDS.find((s) => s.id === id)?.credit
  if (!c) return null
  return <a class="snd-credit" href={c.url} target="_blank" rel="noopener">"{c.title}" by {c.by}, {c.lic}, adapted</a>
}

function NoiseOptions() {
  const { settings } = useSound()
  return <>
    <Slider label="Muffle" value={100 - settings.noise.cutoff} min={0} max={100} onInput={(v) => setNoise({ cutoff: 100 - v })} />
    <Slider label="Swell" value={settings.noise.swell} min={0} max={100} onInput={(v) => setNoise({ swell: v })} />
  </>
}

function BeatOptions() {
  const { settings } = useSound()
  return <>
    <Slider label="Speed" value={settings.beats.beat} min={1} max={30} unit=" a sec" onInput={(v) => setBeats({ beat: v })} />
    <Slider label="Pitch" value={settings.beats.tone} min={100} max={400} unit=" Hz" onInput={(v) => setBeats({ tone: v })} />
  </>
}

function HeartOptions() {
  const { settings } = useSound()
  return <>
    <Slider label="Speed" value={settings.heart.speed} min={40} max={120} unit=" bpm" onInput={(v) => setHeart({ speed: v })} />
    <Slider label="Pitch" value={settings.heart.depth} min={30} max={120} unit=" Hz" onInput={(v) => setHeart({ depth: v })} />
    <Slider label="Softness" value={settings.heart.softness} min={5} max={100} onInput={(v) => setHeart({ softness: v })} />
    <Slider label="Gap" value={settings.heart.gap} min={15} max={50} onInput={(v) => setHeart({ gap: v })} />
    <label class="snd-check">
      <input type="checkbox" checked={settings.heart.ease} onChange={(e) => setHeart({ ease: e.currentTarget.checked })} />
      Slowly ease down to
      <input type="number" class="snd-num" min={40} max={100} value={settings.heart.target} aria-label="Target bpm"
        onChange={(e) => setHeart({ target: Math.max(40, Math.min(100, Number(e.currentTarget.value) || 55)) })} /> bpm
    </label>
  </>
}

function Slider({ label, value, min, max, unit, onInput }: { label: string; value: number; min: number; max: number; unit?: string; onInput: (v: number) => void }) {
  return (
    <label class="snd-slider"><span>{label}</span>
      <input type="range" class="snd-range" min={min} max={max} value={value} onInput={(e) => onInput(Number(e.currentTarget.value))} />
      {unit !== undefined && <span class="snd-val">{value}{unit}</span>}
    </label>
  )
}

/** The pulsing dot with the current rate; while easing down, a line fills from the start rate to the target. Reaching it turns the dot green. */
function Heart() {
  const { settings } = useSound()
  const [pulse, setPulse] = useState(false)
  const [edit, setEdit] = useState<string | null>(null)
  const on = isPlaying('heartbeat')
  const done = () => {
    const n = Number(edit)
    if (edit !== null && edit.trim() && Number.isFinite(n)) setHeart({ speed: Math.round(Math.max(40, Math.min(120, n))) })
    setEdit(null)
  }
  useEffect(() => {
    if (!heartState.beat) return
    setPulse(true)
    const t = setTimeout(() => setPulse(false), 120)
    return () => clearTimeout(t)
  }, [heartState.beat])
  const h = settings.heart
  const bpm = on ? Math.round(heartState.bpm) : h.speed
  const start = heartState.start, k = on && h.ease && start > h.target ? (start - heartState.bpm) / (start - h.target) : 0
  return (
    <div class="snd-center">
      <div class={`heart-dot${pulse && edit === null ? ' pulse' : ''}${on && h.ease && heartState.reached ? ' reached' : ''}`}
        onClick={() => { if (edit === null) setEdit(String(on && h.ease ? h.speed : bpm)) }}>
        {edit === null
          ? <button class="heart-num" aria-label={`${bpm} bpm. Change starting bpm`}>{bpm}</button>
          : <form onSubmit={(e) => { e.preventDefault(); done() }}>
            <input class="heart-in" type="number" inputMode="numeric" min={40} max={120} value={edit} aria-label="Starting bpm" autoFocus
              onFocus={(e) => e.currentTarget.select()} onInput={(e) => setEdit(e.currentTarget.value)} onBlur={done} />
          </form>}
        <small>bpm</small>
      </div>
      {on && h.ease && start > h.target && (
        <div class="heart-line">
          <div class="heart-track"><div class="heart-fill" style={`width:${Math.min(100, k * 100)}%`} /></div>
          <div class="heart-ends"><span>{start}</span><span>{h.target}</span></div>
        </div>
      )}
      <PlayDot id="heartbeat" />
    </div>
  )
}
