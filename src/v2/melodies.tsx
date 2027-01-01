import type { ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'
import { lastTune, loop, loopLoad, loopNotes, loopOpts, tuneSaved } from './drops'
import { useSound } from './sound'
import type { Opts, SavedNote } from './stims'

/** A saved Birdsong melody: everything needed to hear it again exactly as it was. */
export interface Song { id: string; name: string; scale: string; Loop: number; notes: SavedNote[] }

/** Saved melodies live in Birdsong's own settings (so they're in the Backup), as JSON under songs. */
export const songsOf = (o: Opts): Song[] => { try { return JSON.parse(String(o.songs ?? '[]')) } catch { return [] } }

/** Puts a saved melody back and plays it (anywhere in the app): its scale and loop length, then its notes. */
export function playSong(song: Song, opts: Opts, save: (o: Opts) => void) {
  const o = { ...opts, scale: song.scale, Loop: song.Loop }
  save(o); loopOpts(o)
  loopLoad(song.notes, song.name)
}

/** Birdsong's settings and how to save them, so the ♪ panel can offer saved melodies on any page. */
export const shelf: { opts: Opts | null; save: (o: Opts) => void } = { opts: null, save: () => {} }
/** Called with Birdsong's current settings whenever they might have changed. */
export function birdsongFrom(opts: Opts, save: (o: Opts) => void) {
  shelf.opts = opts; shelf.save = save
  loopOpts(opts)
}

/** Birdsong's Options: save what's looping now with a name, then tag it; tap a saved one to hear it again. */
export function Melodies({ opts, save, tag }: {
  opts: Opts; /** With text, shows the Undo bar. */ save: (o: Opts, undo?: string) => void
  /** The For row for one melody (tags it for patterns or feelings), from the app. */
  tag?: (song: Song) => ComponentChildren
}) {
  const songs = songsOf(opts)
  const [name, setName] = useState('')
  const [empty, setEmpty] = useState(false)
  /** A saved melody already has the name that was typed. */
  const [taken, setTaken] = useState<Song | null>(null)
  useSound()
  const last = lastTune()
  const put = (xs: Song[], undo?: string) => save({ ...opts, songs: JSON.stringify(xs) }, undo)
  const keep = (over?: Song) => {
    const song: Song = { id: over?.id ?? Date.now().toString(36), name: over?.name ?? name.trim(), scale: String(opts.scale), Loop: Number(opts.Loop), notes: loopNotes() }
    put(over ? songs.map((x) => (x.id === over.id ? song : x)) : [song, ...songs], over ? `${over.name} replaced` : undefined)
    tuneSaved(song.name)
    setName(''); setTaken(null)
  }
  return (
    <div class="sp-block sp-songs">
      <span>Melodies</span>
      <form class="sp-save" onSubmit={(e) => {
        e.preventDefault()
        const notes = loopNotes()
        if (!name.trim()) return
        if (!notes.length) { setEmpty(true); return }
        setEmpty(false)
        const same = songs.find((x) => x.name.trim().toLowerCase() === name.trim().toLowerCase())
        if (same) setTaken(same); else keep()
      }}>
        <input class="sp-name" value={name} onInput={(e) => { setName(e.currentTarget.value); setTaken(null) }} placeholder="Name this melody" aria-label="Melody name" />
        <button class="sp-save-btn" disabled={!name.trim()}>Save</button>
      </form>
      {empty && <div class="sp-note">No notes playing yet</div>}
      {taken && <div class="sp-note" role="alert">There's already a melody called {taken.name}.
        <button class="sp-save-btn" onClick={() => keep(taken)}>Replace it</button> Or type another name.</div>}
      {last && !(loop.notes.length && !loop.name) && <button class="sp-more sp-last" onClick={() => {
        const o = { ...opts, scale: last.scale, Loop: last.Loop }
        save(o); loopOpts(o); loopLoad(last.notes)
      }}>Bring back my last tune</button>}
      {songs.map((s) => (
        <div class="sp-song" key={s.id}>
          <div class="sp-song-row">
            <button class="sp-song-play" onClick={() => playSong(s, opts, save)}>▶ {s.name} <small>{s.scale}</small></button>
            <button class="sp-song-x" onClick={() => put(songs.filter((x) => x.id !== s.id), `${s.name} deleted`)} aria-label={`Delete ${s.name}`}>✕</button>
          </div>
          {tag?.(s)}
        </div>
      ))}
    </div>
  )
}
