import { db, uid, type WorkoutSession, type SessionExercise, type Recommendation, type RecStatus } from './db'
import { exerciseHistory, evaluateProgression, todayISO, weekStartDate } from './logic'

export async function latestWeek() {
  return (await db.weeks.orderBy('number').last())
}

export async function openSession() {
  return (await db.sessions.where('status').anyOf('active', 'paused').first())
}

export async function startWorkout(dayPlanId: string): Promise<string> {
  const existing = await openSession()
  if (existing) return existing.id
  const day = await db.dayPlans.get(dayPlanId)
  if (!day) throw new Error('Workout day not found')
  const plans = (await db.exercisePlans.where('dayPlanId').equals(dayPlanId).toArray()).sort((a, b) => a.order - b.order)
  const exs = await db.exercises.bulkGet(plans.map((p) => p.exerciseId))
  const exercises: SessionExercise[] = plans.map((p, i) => {
    const e = exs[i]!
    return {
      id: uid(), exerciseId: e.id, exercisePlanId: p.id, name: e.name, muscleGroup: e.muscleGroup,
      repMin: p.repMin, repMax: p.repMax, repNote: p.repNote, videoUrl: e.videoUrl, notes: '',
      sets: p.sets.map((s) => ({ id: uid(), weight: s.weight, reps: null, warmup: s.warmup, done: false })),
    }
  })
  const now = Date.now()
  const s: WorkoutSession = {
    id: uid(), weekId: day.weekId, dayPlanId, dayName: day.name, focus: day.focus, date: todayISO(),
    startedAt: now, elapsedMs: 0, runningSince: now, status: 'active', notes: '', exercises,
  }
  await db.sessions.add(s)
  return s.id
}

export async function saveSession(s: WorkoutSession) {
  await db.sessions.put(s)
}

export async function pauseSession(s: WorkoutSession) {
  const now = Date.now()
  await db.sessions.put({ ...s, status: 'paused', elapsedMs: s.elapsedMs + (s.runningSince ? now - s.runningSince : 0), runningSince: null })
}
export async function resumeSession(s: WorkoutSession) {
  await db.sessions.put({ ...s, status: 'active', runningSince: Date.now() })
}
export async function cancelSession(s: WorkoutSession) {
  await db.sessions.delete(s.id)
}

export async function finishSession(s: WorkoutSession) {
  const now = Date.now()
  const done: WorkoutSession = {
    ...s, status: 'completed', finishedAt: s.finishedAt ?? now,
    elapsedMs: s.elapsedMs + (s.runningSince ? now - s.runningSince : 0), runningSince: null,
  }
  await db.sessions.put(done)
  await generateRecommendations(done)
}

export async function generateRecommendations(s: WorkoutSession) {
  const all = await db.sessions.toArray()
  for (const ex of s.exercises) {
    const h = exerciseHistory(all, ex.exerciseId)
    if (h[h.length - 1]?.session.id !== s.id) continue
    const r = evaluateProgression(h, ex.sets.filter((x) => !x.warmup).length)
    if (r.status !== 'ready') continue
    const open = await db.recommendations.where('exerciseId').equals(ex.exerciseId).filter((x) => x.status === 'pending' || x.status === 'postponed').toArray()
    if (open.some((o) => o.weight === r.weight)) continue
    // older open recommendations are superseded
    for (const o of open) await db.recommendations.update(o.id, { status: 'rejected', decidedAt: Date.now() })
    await db.recommendations.add({ id: uid(), exerciseId: ex.exerciseId, sessionId: s.id, createdAt: Date.now(), weight: r.weight, message: r.message, status: 'pending' })
  }
}

/** Accepting applies the new weight to the latest week's plan only. Past weeks and sessions are never touched. */
export async function decideRecommendation(rec: Recommendation, status: RecStatus, newWeight?: number) {
  await db.transaction('rw', [db.recommendations, db.weeks, db.dayPlans, db.exercisePlans], async () => {
    await db.recommendations.update(rec.id, { status, decidedAt: Date.now(), newWeight })
    if (status !== 'accepted' || newWeight == null) return
    const wk = await latestWeek()
    if (!wk) return
    const dayIds = (await db.dayPlans.where('weekId').equals(wk.id).toArray()).map((d) => d.id)
    const plans = await db.exercisePlans.where('exerciseId').equals(rec.exerciseId).filter((p) => dayIds.includes(p.dayPlanId)).toArray()
    for (const p of plans) {
      const matches = p.sets.some((s) => !s.warmup && s.weight === rec.weight)
      const sets = p.sets.map((s) => (!s.warmup && (!matches || s.weight === rec.weight) ? { ...s, weight: newWeight, note: undefined } : s))
      await db.exercisePlans.update(p.id, { sets })
    }
  })
}

/** Copies a week's whole program into a new week. The source week is left untouched. */
export async function duplicateWeek(sourceWeekId: string): Promise<string> {
  return db.transaction('rw', [db.weeks, db.dayPlans, db.exercisePlans], async () => {
    const last = await latestWeek()
    const n = (last?.number ?? 46) + 1
    const id = uid()
    await db.weeks.add({ id, number: n, startDate: weekStartDate(n), notes: '', createdAt: Date.now() })
    const days = await db.dayPlans.where('weekId').equals(sourceWeekId).toArray()
    for (const d of days) {
      const nd = uid()
      await db.dayPlans.add({ ...d, id: nd, weekId: id })
      const plans = await db.exercisePlans.where('dayPlanId').equals(d.id).toArray()
      await db.exercisePlans.bulkAdd(plans.map((p) => ({ ...p, id: uid(), dayPlanId: nd, sets: p.sets.map((s) => ({ ...s })) })))
    }
    return id
  })
}

export async function deleteWeek(weekId: string) {
  const used = await db.sessions.where('weekId').equals(weekId).count()
  if (used) throw new Error('This week has logged workouts, so it is kept to preserve your history.')
  await db.transaction('rw', [db.weeks, db.dayPlans, db.exercisePlans], async () => {
    const days = await db.dayPlans.where('weekId').equals(weekId).toArray()
    for (const d of days) await db.exercisePlans.where('dayPlanId').equals(d.id).delete()
    await db.dayPlans.where('weekId').equals(weekId).delete()
    await db.weeks.delete(weekId)
  })
}
