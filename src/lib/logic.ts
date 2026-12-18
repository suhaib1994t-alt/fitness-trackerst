import type { BodyEntry, CardioSession, SessionExercise, SetRecord, WorkoutSession, Week, DayPlan } from './db'

export const BASE_WEEK = 47
export const BASE_DATE = '2026-12-11'
const DAY = 86400000

export function todayISO(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${dd}`
}
export function parseISO(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export function addDays(s: string, n: number): string {
  const d = parseISO(s)
  d.setDate(d.getDate() + n)
  return todayISO(d)
}
export function weekNumberForDate(s: string): number {
  const diff = Math.round((parseISO(s).getTime() - parseISO(BASE_DATE).getTime()) / DAY)
  return BASE_WEEK + Math.floor(diff / 7)
}
export function weekStartDate(n: number): string {
  return addDays(BASE_DATE, (n - BASE_WEEK) * 7)
}
export function fmtDate(s: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) {
  return parseISO(s).toLocaleDateString(undefined, opts)
}
export function fmtKg(w: number | null | undefined): string {
  if (w == null) return 'BW'
  return `${+w.toFixed(2)} kg`
}
export function fmtDuration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`
}
export function sessionElapsed(s: WorkoutSession, now = Date.now()): number {
  return s.elapsedMs + (s.runningSince ? now - s.runningSince : 0)
}

/* ---------- sets & volume ---------- */

export const isWorking = (s: SetRecord) => s.done && !s.warmup && (s.reps ?? 0) > 0
export const workingSets = (e: SessionExercise) => e.sets.filter(isWorking)

export function exerciseVolume(e: SessionExercise): number {
  return workingSets(e).reduce((a, s) => a + (s.weight ?? 0) * (s.reps ?? 0), 0)
}
export function sessionVolume(s: WorkoutSession): number {
  return s.exercises.reduce((a, e) => a + exerciseVolume(e), 0)
}
export function sessionCounts(s: WorkoutSession) {
  let sets = 0, reps = 0
  for (const e of s.exercises) for (const x of workingSets(e)) { sets++; reps += x.reps ?? 0 }
  return { sets, reps }
}
export function sessionCompletion(s: WorkoutSession): number {
  const total = s.exercises.reduce((a, e) => a + e.sets.length, 0)
  const done = s.exercises.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0)
  return total ? done / total : 0
}

/** best working set: highest weight, then most reps */
export function topSet(sets: SetRecord[]): SetRecord | undefined {
  let best: SetRecord | undefined
  for (const s of sets) {
    if (!isWorking(s)) continue
    if (!best || (s.weight ?? 0) > (best.weight ?? 0) || ((s.weight ?? 0) === (best.weight ?? 0) && (s.reps ?? 0) > (best.reps ?? 0))) best = s
  }
  return best
}

export function summarizeSets(sets: SetRecord[]): string {
  const ws = sets.filter(isWorking)
  if (!ws.length) return 'No working sets logged'
  const sameW = ws.every((s) => s.weight === ws[0].weight)
  if (sameW) return `${fmtKg(ws[0].weight)} × ${ws.map((s) => s.reps).join(', ')}`
  return ws.map((s) => `${s.weight ?? 'BW'}×${s.reps}`).join(', ') + (ws[0].weight != null ? ' kg' : '')
}

/* ---------- history ---------- */

export interface HistoryPoint {
  session: WorkoutSession
  ex: SessionExercise
  top?: SetRecord
  volume: number
  totalReps: number
}

export function completedSorted(sessions: WorkoutSession[]): WorkoutSession[] {
  return sessions.filter((s) => s.status === 'completed').sort((a, b) => (a.finishedAt ?? a.startedAt) - (b.finishedAt ?? b.startedAt))
}

export function exerciseHistory(sessions: WorkoutSession[], exerciseId: string): HistoryPoint[] {
  const out: HistoryPoint[] = []
  for (const s of completedSorted(sessions)) {
    for (const ex of s.exercises) {
      if (ex.exerciseId !== exerciseId) continue
      if (!workingSets(ex).length) continue
      out.push({ session: s, ex, top: topSet(ex.sets), volume: exerciseVolume(ex), totalReps: workingSets(ex).reduce((a, x) => a + (x.reps ?? 0), 0) })
    }
  }
  return out
}

/** compare two performances: +1 better, 0 same, -1 worse */
export function comparePerf(a: HistoryPoint, b: HistoryPoint): number {
  const aw = a.top?.weight ?? 0, bw = b.top?.weight ?? 0
  if (aw !== bw) return aw > bw ? 1 : -1
  // same top weight: compare reps done at that weight
  const repsAt = (p: HistoryPoint, w: number) => workingSets(p.ex).filter((s) => (s.weight ?? 0) === w).reduce((x, s) => x + (s.reps ?? 0), 0)
  const ar = repsAt(a, aw), br = repsAt(b, bw)
  if (ar !== br) return ar > br ? 1 : -1
  return 0
}

/* ---------- personal records ---------- */

export interface PR {
  exerciseId: string
  name: string
  date: string
  sessionId: string
  weight: number | null
  reps: number
  kind: 'weight' | 'reps'
}

/** PRs: a new heaviest working weight, or more reps at the heaviest weight. First session is the baseline. */
export function personalRecords(sessions: WorkoutSession[]): PR[] {
  const best = new Map<string, { w: number; r: number }>()
  const prs: PR[] = []
  for (const s of completedSorted(sessions)) {
    for (const ex of s.exercises) {
      const t = topSet(ex.sets)
      if (!t) continue
      const w = t.weight ?? 0, r = t.reps ?? 0
      const b = best.get(ex.exerciseId)
      if (!b) { best.set(ex.exerciseId, { w, r }); continue }
      if (w > b.w) {
        prs.push({ exerciseId: ex.exerciseId, name: ex.name, date: s.date, sessionId: s.id, weight: t.weight, reps: r, kind: 'weight' })
        best.set(ex.exerciseId, { w, r })
      } else if (w === b.w && r > b.r) {
        prs.push({ exerciseId: ex.exerciseId, name: ex.name, date: s.date, sessionId: s.id, weight: t.weight, reps: r, kind: 'reps' })
        best.set(ex.exerciseId, { w, r })
      }
    }
  }
  return prs
}

/* ---------- progressive overload ---------- */

export type ProgressionStatus = 'maintain' | 'ready' | 'increased' | 'decreased' | 'needs-data'
export const STATUS_LABEL: Record<ProgressionStatus, string> = {
  maintain: 'Maintain current weight',
  ready: 'Ready for progression',
  increased: 'Weight increased',
  decreased: 'Performance decreased',
  'needs-data': 'Needs more training data',
}

export interface ProgressionResult {
  status: ProgressionStatus
  message: string
  weight: number | null
}

/**
 * Evaluates the latest completed session of an exercise.
 * Only working sets count. "Ready" means every working set hit the top of the rep range and at least the
 * planned number of working sets was done. It is advice only and never changes the plan.
 */
export function evaluateProgression(history: HistoryPoint[], plannedWorkingSets?: number): ProgressionResult {
  const last = history[history.length - 1]
  if (!last) return { status: 'needs-data', message: 'Log this exercise to get a recommendation.', weight: null }
  const prev = history[history.length - 2]
  const ws = workingSets(last.ex)
  const top = last.top!
  const repMax = last.ex.repMax
  const allHit = ws.every((s) => (s.reps ?? 0) >= repMax)
  const enoughSets = ws.length >= (plannedWorkingSets ?? ws.length)
  const bw = top.weight == null
  if (allHit && enoughSets) {
    const desc = ws.every((s) => s.weight === top.weight)
      ? `all ${ws.length} working sets at ${repMax}${repMax === 1 ? '' : '+'} reps using ${fmtKg(top.weight)}`
      : `all ${ws.length} working sets at ${repMax}+ reps`
    return {
      status: 'ready',
      message: bw
        ? `You completed ${desc}. Consider adding reps or making the movement harder.`
        : `Great progress! You completed ${desc}. Consider increasing to the next available weight.`,
      weight: top.weight,
    }
  }
  if (prev) {
    const pw = prev.top?.weight ?? 0, lw = top.weight ?? 0
    if (lw > pw) return { status: 'increased', message: `Up from ${fmtKg(prev.top?.weight)} to ${fmtKg(top.weight)} last session.`, weight: top.weight }
    if (comparePerf(last, prev) < 0) return { status: 'decreased', message: `Fewer reps or less weight than the session before. Check technique, sleep and recovery.`, weight: top.weight }
  }
  const missing = ws.filter((s) => (s.reps ?? 0) < repMax).length
  return {
    status: prev || history.length > 0 ? 'maintain' : 'needs-data',
    message: !enoughSets
      ? `Complete all ${plannedWorkingSets} working sets before progressing.`
      : `${missing} working set${missing === 1 ? '' : 's'} below ${repMax} reps. Keep the weight and build reps.`,
    weight: top.weight,
  }
}

/* ---------- weeks & schedule ---------- */

export function streakWeeks(sessions: WorkoutSession[], today = todayISO()): number {
  const weeks = new Set(completedSorted(sessions).map((s) => weekNumberForDate(s.date)))
  let n = weekNumberForDate(today)
  if (!weeks.has(n)) n-- // current week not trained yet doesn't break the streak
  let streak = 0
  while (weeks.has(n)) { streak++; n-- }
  return streak
}

export function nextDay(days: DayPlan[], sessions: WorkoutSession[], week: Week | undefined): DayPlan | undefined {
  if (!week) return undefined
  const done = new Set(sessions.filter((s) => s.weekId === week.id && s.status === 'completed').map((s) => s.dayPlanId))
  return days.filter((d) => d.weekId === week.id).sort((a, b) => a.order - b.order).find((d) => !done.has(d.id))
}

/* ---------- body ---------- */

export const BODY_FIELDS = [
  { key: 'weight', label: 'Body weight', unit: 'kg' },
  { key: 'waist', label: 'Waist', unit: 'cm' },
  { key: 'belly', label: 'Belly', unit: 'cm' },
  { key: 'chest', label: 'Chest', unit: 'cm' },
  { key: 'arm', label: 'Arm', unit: 'cm' },
  { key: 'thigh', label: 'Thigh', unit: 'cm' },
  { key: 'bodyFat', label: 'Body fat', unit: '%' },
] as const
export type BodyKey = (typeof BODY_FIELDS)[number]['key']

export function bodySeries(entries: BodyEntry[], key: BodyKey) {
  return entries
    .filter((e) => e[key] != null && !Number.isNaN(e[key]))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => ({ date: e.date, value: e[key] as number }))
}

/** change between latest value and the latest value on or before `daysAgo` days before it */
export function changeOver(series: { date: string; value: number }[], daysAgo: number) {
  const last = series[series.length - 1]
  if (!last) return null
  const cutoff = addDays(last.date, -daysAgo)
  const base = [...series].reverse().find((p) => p.date <= cutoff)
  if (!base) return null
  return { delta: last.value - base.value, from: base }
}

/* ---------- reports ---------- */

export interface Report {
  title: string
  from: string
  to: string
  completed: number
  planned: number
  volume: number
  sets: number
  reps: number
  improved: string[]
  unchanged: string[]
  decreased: string[]
  prs: PR[]
  weight?: { start: number; end: number; delta: number }
  measurements: { label: string; delta: number; unit: string }[]
  cardio: { count: number; km: number; minutes: number }
  recommendations: string[]
  exerciseRanges: { name: string; first: string; last: string; delta: number | null }[]
}

export function buildReport(opts: {
  title: string
  from: string
  to: string // inclusive
  /** which workout sessions belong to the report (defaults to sessions dated inside from..to) */
  includeSession?: (s: WorkoutSession) => boolean
  planned: number
  sessions: WorkoutSession[]
  body: BodyEntry[]
  cardio: CardioSession[]
}): Report {
  const { from, to } = opts
  const inRange = (d: string) => d >= from && d <= to
  const all = completedSorted(opts.sessions)
  const inc = opts.includeSession ?? ((s: WorkoutSession) => inRange(s.date))
  const these = all.filter(inc)
  const theseIds = new Set(these.map((s) => s.id))
  const firstStart = these[0]?.startedAt ?? Infinity
  let volume = 0, sets = 0, reps = 0
  for (const s of these) { volume += sessionVolume(s); const c = sessionCounts(s); sets += c.sets; reps += c.reps }

  // exercise comparison: best performance in range vs latest performance before range
  const improved: string[] = [], unchanged: string[] = [], decreased: string[] = []
  const exerciseRanges: Report['exerciseRanges'] = []
  const ids = new Set(these.flatMap((s) => s.exercises.map((e) => e.exerciseId)))
  for (const id of ids) {
    const h = exerciseHistory(all, id)
    const inside = h.filter((p) => theseIds.has(p.session.id))
    if (!inside.length) continue
    const name = inside[0].ex.name
    const before = h.filter((p) => !theseIds.has(p.session.id) && p.session.startedAt < firstStart)
    const lastIn = inside[inside.length - 1]
    const prevOut = before[before.length - 1]
    const firstIn = inside[0]
    const ref = prevOut ?? (inside.length > 1 ? firstIn : undefined)
    const cmpTo = prevOut ? lastIn : inside.length > 1 ? lastIn : undefined
    if (ref && cmpTo) {
      const c = comparePerf(cmpTo, ref)
      ;(c > 0 ? improved : c < 0 ? decreased : unchanged).push(name)
    }
    const startP = prevOut ?? firstIn
    exerciseRanges.push({
      name,
      first: summarizeSets(startP.ex.sets),
      last: summarizeSets(lastIn.ex.sets),
      delta: startP.top?.weight != null && lastIn.top?.weight != null ? lastIn.top.weight - startP.top.weight : null,
    })
  }

  const prs = personalRecords(all).filter((p) => theseIds.has(p.sessionId))

  const ws = bodySeries(opts.body, 'weight')
  const startW = [...ws].reverse().find((p) => p.date < from) ?? ws.find((p) => inRange(p.date))
  const endW = [...ws].reverse().find((p) => inRange(p.date))
  const weight = startW && endW && startW !== endW ? { start: startW.value, end: endW.value, delta: endW.value - startW.value } : undefined
  const measurements: Report['measurements'] = []
  for (const f of BODY_FIELDS) {
    if (f.key === 'weight') continue
    const s = bodySeries(opts.body, f.key)
    const a = [...s].reverse().find((p) => p.date < from) ?? s.find((p) => inRange(p.date))
    const b = [...s].reverse().find((p) => inRange(p.date))
    if (a && b && a !== b) measurements.push({ label: f.label, delta: b.value - a.value, unit: f.unit })
  }

  const cardioIn = opts.cardio.filter((c) => inRange(c.date))
  const cardio = {
    count: cardioIn.length,
    km: cardioIn.reduce((a, c) => a + (c.distanceKm ?? 0), 0),
    minutes: cardioIn.reduce((a, c) => a + (c.durationMin ?? 0), 0),
  }

  // recommendations, only from recorded data
  const recs: string[] = []
  const lastStart = these[these.length - 1]?.startedAt ?? -Infinity
  const hist = (id: string) => exerciseHistory(all.filter((s) => s.startedAt <= lastStart), id)
  const plannedSets = (id: string) => {
    const last = these.flatMap((s) => s.exercises).filter((e) => e.exerciseId === id).pop()
    return last?.sets.filter((s) => !s.warmup).length
  }
  for (const id of ids) {
    const h = hist(id)
    const r = evaluateProgression(h, plannedSets(id))
    const name = h[h.length - 1]?.ex.name
    if (!name) continue
    if (r.status === 'ready') recs.push(`${name}: progression criteria met at ${fmtKg(r.weight)}. Consider the next available weight.`)
    else if (r.status === 'decreased') recs.push(`${name}: performance dropped. Review technique and recovery before adding weight.`)
    else if (r.status === 'maintain') recs.push(`${name}: keep ${fmtKg(r.weight)} and work toward the top of the rep range.`)
    // stalled for 3+ sessions
    if (h.length >= 3) {
      const last3 = h.slice(-3)
      if (comparePerf(last3[2], last3[0]) === 0 && comparePerf(last3[1], last3[0]) === 0) recs.push(`${name}: no change over the last 3 sessions. Consider a small change in reps, tempo or weight.`)
    }
  }
  const declining = decreased.length
  if (declining >= 3) recs.push('Several exercises declined. Consider extra rest or a lighter session for recovery.')
  if (these.length < opts.planned) recs.push(`${opts.planned - these.length} planned workout${opts.planned - these.length === 1 ? '' : 's'} missed. Aim to complete all planned sessions.`)

  return {
    title: opts.title, from, to, completed: these.length, planned: opts.planned, volume, sets, reps,
    improved, unchanged, decreased, prs, weight, measurements, cardio, recommendations: recs, exerciseRanges,
  }
}
