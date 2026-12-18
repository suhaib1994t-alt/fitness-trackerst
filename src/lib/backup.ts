import { db, TABLES, setMeta, type WorkoutSession } from './db'
import { isWorking } from './logic'

function download(name: string, data: BlobPart, type: string) {
  const blob = new Blob([data], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(r.result as string)
    r.onerror = rej
    r.readAsDataURL(b)
  })
const dataUrlToBlob = async (u: string) => (await fetch(u)).blob()

const stamp = () => new Date().toISOString().slice(0, 10)

export async function buildBackup(includePhotos = true) {
  const out: Record<string, unknown[]> = {}
  for (const t of TABLES) {
    if (t === 'photos') {
      out.photos = includePhotos
        ? await Promise.all((await db.photos.toArray()).map(async (p) => ({ ...p, blob: await blobToDataUrl(p.blob) })))
        : []
    } else out[t] = await db.table(t).toArray()
  }
  return { app: 'personal-fitness-tracker', version: 1, exportedAt: new Date().toISOString(), data: out }
}

export async function exportJSON(includePhotos = true) {
  const b = await buildBackup(includePhotos)
  download(`fitness-backup-${stamp()}.json`, JSON.stringify(b), 'application/json')
  await setMeta('lastBackup', Date.now())
}

export async function restoreJSON(file: File) {
  const parsed = JSON.parse(await file.text())
  if (parsed?.app !== 'personal-fitness-tracker' || !parsed.data) throw new Error('This file is not a Personal Fitness Tracker backup.')
  const data = parsed.data as Record<string, unknown[]>
  const photos = await Promise.all(
    ((data.photos ?? []) as { blob: string }[]).map(async (p) => ({ ...p, blob: await dataUrlToBlob(p.blob) })),
  )
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) {
      await db.table(t).clear()
      const rows = t === 'photos' ? photos : data[t] ?? []
      if (rows.length) await db.table(t).bulkAdd(rows)
    }
  })
}

const esc = (v: unknown) => {
  if (v == null) return ''
  const s = String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const toCSV = (rows: unknown[][]) => rows.map((r) => r.map(esc).join(',')).join('\n')

export async function exportWorkoutsCSV() {
  const sessions: WorkoutSession[] = await db.sessions.where('status').equals('completed').sortBy('startedAt')
  const weeks = new Map((await db.weeks.toArray()).map((w) => [w.id, w.number]))
  const rows: unknown[][] = [['date', 'week', 'day', 'exercise', 'muscle_group', 'set', 'type', 'weight_kg', 'reps', 'completed', 'volume_kg', 'exercise_notes', 'session_notes']]
  for (const s of sessions)
    for (const e of s.exercises)
      e.sets.forEach((x, i) =>
        rows.push([s.date, weeks.get(s.weekId) ?? '', s.dayName, e.name, e.muscleGroup, i + 1, x.warmup ? 'warm-up' : 'working', x.weight ?? 'bodyweight', x.reps ?? '', x.done ? 'yes' : 'no', isWorking(x) ? (x.weight ?? 0) * (x.reps ?? 0) : 0, e.notes, s.notes]),
      )
  download(`workouts-${stamp()}.csv`, toCSV(rows), 'text/csv')
}

export async function exportBodyCSV() {
  const rows: unknown[][] = [['date', 'weight_kg', 'waist_cm', 'belly_cm', 'chest_cm', 'arm_cm', 'thigh_cm', 'body_fat_pct', 'notes']]
  for (const b of await db.body.orderBy('date').toArray()) rows.push([b.date, b.weight, b.waist, b.belly, b.chest, b.arm, b.thigh, b.bodyFat, b.notes])
  download(`body-${stamp()}.csv`, toCSV(rows), 'text/csv')
}

export async function exportCardioCSV() {
  const rows: unknown[][] = [['date', 'activity', 'duration_min', 'distance_km', 'incline_pct', 'speed_kmh', 'calories', 'notes']]
  for (const c of await db.cardio.orderBy('date').toArray()) rows.push([c.date, c.activity, c.durationMin, c.distanceKm, c.incline, c.speed, c.calories, c.notes])
  download(`cardio-${stamp()}.csv`, toCSV(rows), 'text/csv')
}

export async function deleteAllData() {
  await db.delete()
  location.reload()
}

/** Downscale a photo before storing it on the phone. */
export async function shrinkImage(file: File, max = 1280): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * scale)
  c.height = Math.round(bmp.height * scale)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return new Promise((res) => c.toBlob((b) => res(b ?? file), 'image/jpeg', 0.85))
}
