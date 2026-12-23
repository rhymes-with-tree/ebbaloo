import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { STIMS, type Opts, type Runner, type Stim } from './stims'
import { Page } from './ui'
import { HearList, SoundButton } from './sounds'
import { Melodies, playSong, songsOf, type Song } from './melodies'
import type { SoundId } from './sound'

/** A canvas running one stim. Tiles run at low resolution; full screen uses the phone's pixels. */
function StimCanvas({ stim, opts, tile, onLabel, runnerRef }: {
  stim: Stim; opts: Opts; tile?: boolean; onLabel?: (s: string) => void
  /** Lets the full screen reach the running stim (for Erase). */
  runnerRef?: { current: Runner | null }
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const optsRef = useRef(opts)
  optsRef.current = opts
  const own = useRef<Runner | null>(null)
  const runner = runnerRef ?? own
  useEffect(() => {
    const cv = ref.current!
    const dpr = tile ? 1 : Math.min(2, devicePixelRatio || 1)
    let raf = 0, last = performance.now()
    const size = () => {
      cv.width = Math.round(cv.clientWidth * dpr)
      cv.height = Math.round(cv.clientHeight * dpr)
      // a resize starts the stim again: carry Birdsong's notes over
      const kept = runner.current?.getNotes?.()
      runner.current = stim.make(cv.getContext('2d')!, cv.width, cv.height, () => optsRef.current, !!tile)
      if (kept?.length) runner.current.setNotes?.(kept)
    }
    size()
    const ro = new ResizeObserver(() => { if (Math.abs(cv.width - cv.clientWidth * dpr) > 2 || Math.abs(cv.height - cv.clientHeight * dpr) > 2) size() })
    ro.observe(cv)
    let shown = ''
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      runner.current!.frame(dt)
      const l = runner.current!.label?.()
      if (onLabel && l !== undefined && l !== shown) { shown = l; onLabel(l) }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); ro.disconnect() }
  }, [stim, tile])
  const at = (e: PointerEvent) => {
    const cv = ref.current!, r = cv.getBoundingClientRect()
    return [((e.clientX - r.left) * cv.width) / r.width, ((e.clientY - r.top) * cv.height) / r.height] as const
  }
  return (
    <canvas ref={ref} class={tile ? 'stim-tile-cv' : 'stim-cv'} onContextMenu={(e) => e.preventDefault()}
      onPointerDown={tile ? undefined : (e) => { (e.currentTarget as HTMLCanvasElement).setPointerCapture(e.pointerId); runner.current?.down?.(...at(e), e.pointerId) }}
      onPointerMove={tile ? undefined : (e) => runner.current?.move?.(...at(e), e.pointerId)}
      onPointerUp={tile ? undefined : (e) => runner.current?.up?.(e.pointerId)}
      onPointerCancel={tile ? undefined : (e) => runner.current?.up?.(e.pointerId)}
      onWheel={tile ? undefined : (e) => { if (runner.current?.wheel) { e.preventDefault(); runner.current.wheel(e.deltaY) } }} />
  )
}

export const optsFor = (saved: Record<string, Opts> | undefined, s: Stim): Opts => ({ ...s.defaults, ...saved?.[s.id] })

export function StimHome({ saved, open, openSound, back }: { saved?: Record<string, Opts>; open: (id: string) => void; openSound: (id: SoundId) => void; back: () => void }) {
  return (
    <Page section="stim" onBack={back}>
      <div class="stim-tiles first">
        {STIMS.map((s) => (
          <button key={s.id} class="stim-tile" onClick={() => open(s.id)} aria-label={s.name}>
            <StimCanvas stim={s} opts={optsFor(saved, s)} tile />
            <span>{s.name}</span>
          </button>
        ))}
      </div>
      <HearList open={openSound} />
    </Page>
  )
}

/** One stim filling the screen. Swipe (Watch, except Spin) or ‹ › to go to the next one; Options opens and closes its settings. */
export function StimFull({ id, saved, setOpts, go, close, extra, tagSong }: {
  id: string; saved?: Record<string, Opts>; setOpts: (id: string, o: Opts) => void; go: (id: string) => void; close: () => void
  /** Shown at the end of the Options panel (which patterns this stim is a tool for). */
  extra?: (stim: Stim) => ComponentChildren
  /** The For row for one saved Birdsong melody. */
  tagSong?: (song: Song) => ComponentChildren
}) {
  // an id like drops:Lydian opens Birdsong set to that scale; drops:song:<id> plays a saved melody (both from tags)
  const [base, variant, songId] = id.split(':')
  const i = Math.max(0, STIMS.findIndex((s) => s.id === base))
  const stim = STIMS[i]
  const opts = optsFor(saved, stim)
  useEffect(() => {
    if (variant === 'song') { const song = songsOf(opts).find((x) => x.id === songId); if (song) playSong(song, opts, (o) => setOpts(stim.id, o), running) }
    else if (variant && stim.variant && opts[stim.variant] !== variant) setOpts(stim.id, { ...opts, [stim.variant]: variant })
  }, [id])
  const [panel, setPanel] = useState(false)
  const [label, setLabel] = useState('')
  const running = useRef<Runner | null>(null)
  const swipe = useRef<{ x: number; y: number } | null>(null)
  // Swipe goes to the next stim only on Watch stims where dragging doesn't do anything else (Spin turns instead).
  const swipes = stim.group === 'WATCH' && !stim.handlesDrag
  const step = (by: number) => go(STIMS[(i + by + STIMS.length) % STIMS.length].id)
  const set = (k: string, v: Opts[string]) => setOpts(stim.id, { ...opts, [k]: v })
  return (
    <div class="stim-full"
      onPointerDown={swipes ? (e) => { swipe.current = { x: e.clientX, y: e.clientY } } : undefined}
      onPointerUp={swipes ? (e) => {
        const s = swipe.current
        swipe.current = null
        if (s && Math.abs(e.clientX - s.x) > 60 && Math.abs(e.clientX - s.x) > Math.abs(e.clientY - s.y) * 1.5) step(e.clientX < s.x ? 1 : -1)
      } : undefined}>
      <StimCanvas key={stim.id} stim={stim} opts={opts} onLabel={setLabel} runnerRef={running} />
      {stim.id === 'breathe' && <div class="stim-label" style={`color:${opts.fg}`}>{label}</div>}
      <div class="stim-snd"><SoundButton dark /></div>
      <button class="stim-close" onClick={close} aria-label="Back to Soothe and Play">✕</button>
      <div class="stim-nav">
        <button class="stim-pill" onClick={() => step(-1)} aria-label="Previous">‹</button>
        <button class="stim-pill" onClick={() => setPanel(!panel)}>{panel ? 'Close' : 'Options'}</button>
        {stim.erasable && <button class="stim-pill" onClick={() => running.current?.clear?.()}>Erase</button>}
        <button class="stim-pill" onClick={() => step(1)} aria-label="Next">›</button>
      </div>
      {panel && (
        <div class="stim-panel" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
          <div class="stim-panel-name">{stim.name}</div>
          {stim.id === 'drops' && <Melodies opts={opts} live={running} save={(o) => setOpts(stim.id, o)} tag={tagSong} />}
          {stim.options.map((op) => {
            const v = opts[op.key]
            if (op.kind === 'step') return (
              <div class="sp-row" key={op.key}><span>{op.label}</span>
                <span class="sp-step">
                  <button onClick={() => set(op.key, Math.max(op.min, Number(v) - 1))} aria-label={`Less ${op.label}`}>−</button>
                  <b>{op.minWord && Number(v) === op.min ? op.minWord : `${v}${op.unit ?? ''}`}</b>
                  <button onClick={() => set(op.key, Math.min(op.max, Number(v) + 1))} aria-label={`More ${op.label}`}>+</button>
                </span>
              </div>
            )
            if (op.kind === 'color') return (
              <div class="sp-row" key={op.key}><span>{op.label}</span>
                <input type="color" class="sp-color" value={String(v)} onInput={(e) => set(op.key, e.currentTarget.value)} aria-label={op.label} />
              </div>
            )
            if (op.kind === 'check') return (
              <label class="sp-row" key={op.key}><span>{op.label}</span>
                <input type="checkbox" checked={!!v} onChange={(e) => set(op.key, e.currentTarget.checked)} />
              </label>
            )
            if (op.kind === 'pick') return (
              <label class="sp-row" key={op.key}><span>{op.label}</span>
                <select class="sp-pick" value={String(v)} onChange={(e) => set(op.key, e.currentTarget.value)}>
                  {op.choices.map((c) => <option key={c} value={c}>{op.labelOf?.(c, opts) ?? c}</option>)}
                </select>
              </label>
            )
            if (op.kind === 'word') {
              const of = String(opts[op.of])
              let map: Record<string, string> = {}
              try { map = JSON.parse(String(v ?? '{}')) } catch { /* starts fresh */ }
              return (
                <label class="sp-row" key={op.key}><span>{op.label}</span>
                  <input class="sp-name sp-word" value={map[of] ?? op.start(of)} aria-label={`${op.label} for ${of}`}
                    onInput={(e) => set(op.key, JSON.stringify({ ...map, [of]: e.currentTarget.value }))} />
                </label>
              )
            }
            if (op.kind === 'swatches') return (
              <div class="sp-block" key={op.key}><span>{op.label}</span>
                <div class="sp-swatches">
                  {op.choices.map((c) => <button key={c} class={`sp-sw${v === c ? ' on' : ''}`} style={`background:${c}`} onClick={() => set(op.key, c)} aria-label={c} />)}
                  <input type="color" class="sp-color" value={String(v)} onInput={(e) => set(op.key, e.currentTarget.value)} aria-label={`Other ${op.label}`} />
                </div>
              </div>
            )
            const list = v as string[]
            return (
              <div class="sp-block" key={op.key}><span>{op.label}</span>
                <div class="sp-swatches">
                  {list.map((c, j) => <input key={j} type="color" class="sp-color" value={c} aria-label={`${op.label} ${j + 1}`}
                    onInput={(e) => set(op.key, list.map((x, k) => (k === j ? e.currentTarget.value : x)))} />)}
                  {list.length < op.max && <button class="sp-more" onClick={() => set(op.key, [...list, '#ffffff'])} aria-label="Add a color">+</button>}
                  {list.length > 1 && <button class="sp-more" onClick={() => set(op.key, list.slice(0, -1))} aria-label="Remove a color">−</button>}
                </div>
              </div>
            )
          })}
          {extra?.(stim)}
          <button class="sp-reset" onClick={() => setOpts(stim.id, { ...stim.defaults, ...(opts.songs ? { songs: opts.songs } : {}), ...(opts.moods ? { moods: opts.moods } : {}) })}>Reset</button>
        </div>
      )}
    </div>
  )
}
