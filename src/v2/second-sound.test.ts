/** Timers, Birdsong and the sounds, as the second review found them. A stand-in plays the part of the phone's audio. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

class Param { value = 1; ramps: [number, number][] = []; setValueAtTime(v: number) { this.value = v } linearRampToValueAtTime(v: number, t: number) { this.ramps.push([v, t]); this.value = v } exponentialRampToValueAtTime() {} setTargetAtTime(v: number) { this.value = v } cancelScheduledValues() {} }
class Node_ { gain = new Param(); frequency = new Param(); Q = new Param(); pan = new Param(); type = ''; buffer = null; loop = false; started = 0; stopped = 0
  connect(x: unknown) { return x } disconnect() {} start() { this.started++ } stop() { this.stopped++ } }
let made: FakeAudio
class FakeAudio {
  state = 'running'; currentTime = 0; sampleRate = 100; destination = new Node_(); onstatechange: (() => void) | null = null; gains: Node_[] = []; oscs: Node_[] = []
  constructor() { made = this }
  createGain() { const n = new Node_(); this.gains.push(n); return n }
  createOscillator() { const n = new Node_(); this.oscs.push(n); return n }
  createBiquadFilter() { return new Node_() } createStereoPanner() { return new Node_() } createConvolver() { return new Node_() } createBufferSource() { return new Node_() }
  createBuffer() { return { getChannelData: () => new Float32Array(400) } }
  decodeAudioData() { return Promise.resolve({}) }
  resume() { return Promise.resolve() }
  to(state: string) { this.state = state; this.onstatechange?.() }
}
const store = new Map<string, string>()
beforeEach(() => {
  vi.resetModules(); store.clear()
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) }, removeItem: (k: string) => { store.delete(k) } })
  vi.stubGlobal('AudioContext', FakeAudio)
  vi.stubGlobal('window', globalThis)
  vi.useFakeTimers({ now: new Date('2026-12-31T10:00') })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
const min = (n: number, name = '') => ({ name, sec: n * 60, color: '#000000' })

describe('a timer that ended', () => {
  it('is remembered, with when, until it is closed or another starts', async () => {
    const t = await import('./timer')
    t.begin('sets', [min(1), min(1)], 1, 'A set of timers')
    await vi.advanceTimersByTimeAsync(120_000)
    expect(t.ended()).toEqual({ owner: 'sets', at: new Date('2026-12-31T10:02').getTime() })
    t.prepare('timer', [min(5)])
    expect(t.ended()?.owner).toBe('sets')
    vi.resetModules()
    const again = await import('./timer')
    expect(again.ended()?.owner).toBe('sets')
    again.begin('timer', [min(5)])
    expect(again.ended()).toBeNull()
  })
  it('says nothing when it was ended by hand, or was Lights out', async () => {
    const t = await import('./timer')
    t.begin('timer', [min(1)]); t.skip()
    expect(t.ended()).toBeNull()
    t.lightsOut()
    expect([t.timerState().quiet, t.leftNow()]).toEqual([true, 1800])
    const before = made.oscs.length
    await vi.advanceTimersByTimeAsync(1800_000)
    expect([t.timerState().done, t.ended(), made.oscs.length]).toEqual([true, null, before])
  })
  it('goes on over midnight, and its steps from before midnight are not ticked today', async () => {
    vi.setSystemTime(new Date('2026-12-31T23:50'))
    const t = await import('./timer')
    t.begin('rt', [min(5), min(30)], 1, 'Wind down')
    vi.clearAllTimers(); vi.resetModules()
    vi.setSystemTime(new Date('2027-01-01T00:10'))
    const u = await import('./timer')
    expect(u.timerState().running).toBe(true)
    await vi.advanceTimersByTimeAsync(0)
    expect([u.timerState().idx, Math.round(u.leftNow())]).toEqual([1, 900])
    vi.clearAllTimers(); vi.resetModules()
    // the run ended at 12:25 and was found the next day
    vi.setSystemTime(new Date('2027-01-02T09:00'))
    const w = await import('./timer')
    await vi.advanceTimersByTimeAsync(0)
    expect(w.timerState().done || !w.busy()).toBe(true)
    expect(w.takeFinished()).toBeNull()
  })
  it('Reset can be taken back, and the clock kept going meanwhile', async () => {
    const t = await import('./timer')
    t.begin('timer', [min(5)])
    await vi.advanceTimersByTimeAsync(60_000)
    const undo = t.reset()
    t.prepare('timer', [min(5)])
    expect(t.leftNow()).toBe(300)
    await vi.advanceTimersByTimeAsync(10_000)
    undo()
    expect([t.timerState().running, Math.round(t.leftNow())]).toEqual([true, 230])
    await vi.advanceTimersByTimeAsync(230_000)
    expect(t.timerState().done).toBe(true)
  })
})

describe('the chime', () => {
  it('has an off switch and its own volume', async () => {
    const s = await import('./sound')
    s.unlockAudio()
    s.chime(s.CHIME_END)
    expect(made.oscs).toHaveLength(4)
    s.setChime({ vol: 0.1 })
    s.chime([500])
    expect(Math.max(...made.gains.at(-1)!.gain.ramps.map(([v]) => v))).toBeCloseTo(0.1)
    s.setChime({ on: false })
    s.chime(s.CHIME_END)
    expect(made.oscs).toHaveLength(5)
  })
  it('buzzes even before any sound was used', async () => {
    const vibrate = vi.fn()
    vi.stubGlobal('navigator', { vibrate })
    const s = await import('./sound')
    s.chime([1, 2, 3, 4])
    expect(vibrate).toHaveBeenCalledWith([200, 100, 200])
  })
})

describe('sounds', () => {
  it('come in over two seconds and go out over half of one', async () => {
    const s = await import('./sound')
    s.play('fan')
    const fade = made.gains[1]
    expect(fade.gain.ramps).toEqual([[1, 2]])
    s.stop('fan')
    expect(s.isPlaying('fan')).toBe(false)
    expect(fade.gain.ramps.at(-1)).toEqual([0, 0.5])
  })
  it('say so while a recording loads, and when it can\'t be had', async () => {
    let answer: (r: unknown) => void = () => {}
    vi.stubGlobal('fetch', () => new Promise((r) => { answer = r }))
    const s = await import('./sound')
    s.play('rain')
    expect([s.isPlaying('rain'), s.isLoading('rain')]).toEqual([true, true])
    answer({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) })
    await vi.advanceTimersByTimeAsync(0)
    expect(s.isLoading('rain')).toBe(false)
    s.play('fire')
    answer({ ok: false, status: 404 })
    await vi.advanceTimersByTimeAsync(0)
    expect([s.isPlaying('fire'), s.isMissing('fire')]).toEqual([false, true])
  })
  it('stay quiet after a call until asked, whatever a timer does', async () => {
    const s = await import('./sound')
    s.play('fan'); made.to('running')
    const fade = made.gains[1]
    made.to('interrupted')
    expect([s.isPaused(), fade.gain.value]).toEqual([true, 0])
    s.unlockAudio(); made.to('running')
    expect([s.isPaused(), fade.gain.value]).toEqual([true, 0])
    s.goOn()
    expect([s.isPaused(), fade.gain.value]).toEqual([false, 1])
  })
  it('come back by themselves when the phone gives them back', async () => {
    const s = await import('./sound')
    s.play('fan'); made.to('running'); made.to('interrupted'); made.to('running')
    expect(s.isPaused()).toBe(false)
  })
  it('a color played from Sleep or Sensory leaves the saved one alone', async () => {
    const s = await import('./sound')
    s.setNoise({ color: 40 })
    s.playNoise(92)
    expect([s.colorNow(), s.getSettings().noise.color, s.nameOf('noise')]).toEqual([92, 40, 'Deep brown'])
    s.stop('noise')
    expect(s.colorNow()).toBe(40)
    s.playNoise(0); s.setNoise({ color: 50 })
    expect([s.colorNow(), s.getSettings().noise.color]).toEqual([50, 50])
  })
  it('the cutoff does something at every color, and all the way open sounds as before', async () => {
    const { cutoffHz } = await import('./sound')
    expect(cutoffHz(85, 100)).toBeCloseTo(20000 * (250 / 20000) ** (19 / 34))
    expect(cutoffHz(20, 50)).toBeCloseTo(40 * 500 ** 0.5)
    expect(cutoffHz(100, 90)).toBeLessThan(cutoffHz(100, 100))
  })
})

describe('Birdsong', () => {
  const song = [{ b: 1, i: 0, o: 0, d: 0 }, { b: 2, i: 0, o: 1, d: 0 }, { b: 3, i: 0, o: 4.5, d: 0 }]
  const places = (d: typeof import('./drops')) => d.loopNotes().map((n) => n.o)
  it('keeps the order and spacing when the loop gets longer, and when it goes back', async () => {
    const d = await import('./drops')
    d.loopLoad(song)
    made.currentTime = 2.3
    d.loopOpts({ scale: 'Major', Loop: 8 })
    expect(places(d)).toEqual([0, 1, 4.5])
    const next = d.loop.notes.map((n) => n.next)
    // the next ones due are still in the same order from here
    expect(next.every((n) => n >= made.currentTime && n < made.currentTime + 8.1)).toBe(true)
    d.loopOpts({ scale: 'Major', Loop: 3 }); d.loopOpts({ scale: 'Major', Loop: 6 })
    expect(places(d)).toEqual([0, 1, 4.5])
  })
  it('keeps the last unsaved tune through Clear, a saved melody and closing', async () => {
    const d = await import('./drops')
    d.loopLoad(song)
    d.loopClear()
    expect(d.lastTune()).toMatchObject({ notes: song, Loop: 6 })
    d.loopLoad(song.slice(0, 2), 'Calm')
    d.loopClear() // a saved one isn't lost, so it doesn't take the place
    expect(d.lastTune()!.notes).toHaveLength(3)
  })
  it('a step that plays a melody puts back what was there', async () => {
    const d = await import('./drops')
    d.loopLoad(song)
    const back = d.loopKeep()
    d.loopOpts({ scale: 'Dorian', Loop: 4 }); d.loopLoad([song[0]], 'Calm')
    back()
    expect([places(d), d.loop.name, d.loop.L, d.loop.scale]).toEqual([[0, 1, 4.5], '', 6, 'Major'])
    d.loopClear()
    const quiet = d.loopKeep()
    d.loopLoad([song[0]], 'Calm')
    quiet()
    const s = await import('./sound')
    expect([d.loop.notes, s.isPlaying('birdsong')]).toEqual([[], false])
  })
  it('two volumes become one that sounds the same', async () => {
    const { foldVolume } = await import('./drops')
    expect(foldVolume(6, null)).toBeCloseTo(0.4648)
    expect(foldVolume(10, 0.5)).toBe(0.5)
  })
})

it('a dark timer color is made lighter in Dark mode only', async () => {
  const { shown } = await import('./timerPage')
  expect(shown('#6E6A86', false)).toBe('#6E6A86')
  expect(shown('#1a1a2e', true)).not.toBe('#1a1a2e')
  expect(shown('#ffffff', true)).toBe('#ffffff')
})
