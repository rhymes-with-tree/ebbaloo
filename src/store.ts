import { get, set } from 'idb-keyval'
import { defaultData, isData, upgrade, type Data } from './model'

const KEY = 'symptom-tracker:data'

export async function load(): Promise<Data> {
  const d = await get(KEY)
  return isData(d) ? upgrade(d) : defaultData()
}

export async function save(d: Data) {
  await set(KEY, d)
}

export function exportFile(d: Data) {
  const blob = new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `ebbaloo-backup-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(a.href)
}

export async function importFile(file: File): Promise<Data> {
  const parsed = JSON.parse(await file.text())
  if (!isData(parsed)) throw new Error('That file is not an Ebbaloo backup.')
  return upgrade(parsed)
}
