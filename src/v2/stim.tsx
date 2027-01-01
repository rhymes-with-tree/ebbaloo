import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { STIMS, type Opts, type Runner, type Stim } from './stims'
import { Page } from './ui'
import { HearList, SoundButton, Volume } from './sounds'
import { Melodies, birdsongFrom, playSong, songsOf, type Song } from './melodies'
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
      // a resize starts the stim again (Birdsong's loop lives on its own, so nothing is lost)
      runner.current = stim.make(cv.getContext('2d')!, cv.width, cv.height, () => optsRef.current, !!tile)
    }
    // With the phone's Reduce Motion on, a tile is a still picture; the stim moves once it's opened.
    const still = tile && matchMedia('(prefers-reduced-motion: reduce)').matches
    const picture = () => { if (still) for (let i = 0; i < 40; i++) runner.current!.frame(0.05) }
    size(); picture()
    const ro = new ResizeObserver(() => { if (Math.abs(cv.width - cv.clientWidth * dpr) > 2 || Math.abs(cv.height - cv.clientHeight * dpr) > 2) { size(); picture() } })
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
    if (!still) raf = requestAnimationFrame(loop)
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
          <button key={s.id} class="stim-tile" onClick={() => open(s.id)} aria-label={s.id === 'drops' ? `${s.name}, plays out loud` : s.name}>
            <StimCanvas stim={s} opts={optsFor(saved, s)} tile />
            <span>{s.id === 'drops' ? '♪ ' : ''}{s.name}</span>
          </button>
        ))}
      </div>
      <HearList open={openSound} />
    </Page>
  )
}

/** One stim filling the screen. Swipe (Watch, except Spin) or ‹ › to go to the next one; Options opens and closes its settings. */
export function StimFull({ id, saved, setOpts, go, close, extra, tagSong, tagWord, variantNames }: {
  id: string; saved?: Record<string, Opts>; setOpts: (id: string, o: Opts, undo?: string) => void; go: (id: string) => void; close: () => void
  /** Shown at the end of the Options panel (which patterns this stim is a tool for). */
  extra?: (stim: Stim) => ComponentChildren
  /** The For row for one saved Birdsong melody. */
  tagSong?: (song: Song) => ComponentChildren
  /**
   * The one row for a variant (Birdsong's scale): its own word plus the patterns and feelings it's for, from the app.
   * Without it (the try-it page) the word is a plain box.
   */
  tagWord?: (stim: Stim, value: string, label: string, word: { value: string; set: (s: string) => void }) => ComponentChildren
  /** What a variant is tagged for, shown beside its name in the dropdown. */
  variantNames?: (stim: Stim, value: string) => string[]
}) {
  // an id like drops:Lydian opens Birdsong set to that scale; drops:song:<id> plays a saved melody (both from tags)
  const [base, variant, songId] = id.split(':')
  const i = Math.max(0, STIMS.findIndex((s) => s.id === base))
  const stim = STIMS[i]
  const opts = optsFor(saved, stim)
  if (stim.id === 'drops') birdsongFrom(opts, (o) => setOpts(stim.id, o))
  useEffect(() => {
    if (variant === 'song') { const song = songsOf(opts).find((x) => x.id === songId); if (song) playSong(song, opts, (o) => setOpts(stim.id, o)) }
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
      {stim.id === 'drops' && <div class="stim-loud">♪ Plays out loud</div>}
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
          {stim.id === 'drops' && <><Melodies opts={opts} save={(o, undo) => setOpts(stim.id, o, undo)} tag={tagSong} />
            {/* the same volume as under the bird: there's only one */}
            <label class="sp-row"><span>Volume</span><Volume id="birdsong" /></label></>}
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
                  {op.choices.map((c) => {
                    // the scale's word, then what it's tagged for: Mixolydian · easygoing, Migraine
                    const base = op.labelOf?.(c, opts) ?? c, more = (stim.variant === op.key && variantNames?.(stim, c)) || []
                    return <option key={c} value={c}>{!more.length ? base : base === c ? `${c} · ${more.join(', ')}` : `${base}, ${more.join(', ')}`}</option>
                  })}
                </select>
              </label>
            )
            if (op.kind === 'word') {
              const of = String(opts[op.of])
              let map: Record<string, string> = {}
              try { map = JSON.parse(String(v ?? '{}')) } catch { /* starts fresh */ }
              const word = { value: map[of] ?? op.start(of), set: (s: string) => set(op.key, JSON.stringify({ ...map, [of]: s })) }
              if (tagWord) return <div key={op.key}>{tagWord(stim, of, op.label, word)}</div>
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
