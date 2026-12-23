import type { ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'
import { loopLoad, loopNotes, loopOpts } from './drops'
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
  opts: Opts; save: (o: Opts) => void
  /** The For row for one melody (tags it for patterns or feelings), from the app. */
  tag?: (song: Song) => ComponentChildren
}) {
  const songs = songsOf(opts)
  const [name, setName] = useState('')
  const [empty, setEmpty] = useState(false)
  const put = (xs: Song[], o = opts) => save({ ...o, songs: JSON.stringify(xs) })
  return (
    <div class="sp-block sp-songs">
      <span>Melodies</span>
      <form class="sp-save" onSubmit={(e) => {
        e.preventDefault()
        const notes = loopNotes()
        if (!name.trim()) return
        if (!notes.length) { setEmpty(true); return }
        setEmpty(false)
        put([{ id: Date.now().toString(36), name: name.trim(), scale: String(opts.scale), Loop: Number(opts.Loop), notes }, ...songs])
        setName('')
      }}>
        <input class="sp-name" value={name} onInput={(e) => setName(e.currentTarget.value)} placeholder="Name this melody" aria-label="Melody name" />
        <button class="sp-save-btn" disabled={!name.trim()}>Save</button>
      </form>
      {empty && <div class="sp-note">No notes playing yet</div>}
      {songs.map((s) => (
        <div class="sp-song" key={s.id}>
          <div class="sp-song-row">
            <button class="sp-song-play" onClick={() => playSong(s, opts, save)}>▶ {s.name} <small>{s.scale}</small></button>
            <button class="sp-song-x" onClick={() => put(songs.filter((x) => x.id !== s.id))} aria-label={`Delete ${s.name}`}>✕</button>
          </div>
          {tag?.(s)}
        </div>
      ))}
    </div>
  )
}
