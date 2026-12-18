import { describe, it, expect } from 'vitest'
import { evaluateProgression, exerciseHistory, personalRecords, weekNumberForDate, weekStartDate, sessionVolume, buildReport, changeOver } from './logic'
import type { WorkoutSession, SetRecord } from './db'

let n = 0
const set = (weight: number | null, reps: number | null, warmup = false, done = true): SetRecord => ({ id: String(n++), weight, reps, warmup, done })
const sess = (date: string, sets: SetRecord[], ex = 'idp', repMax = 10): WorkoutSession => ({
  id: 's' + n++, weekId: 'w', dayPlanId: 'd', dayName: 'PUSH', focus: '', date, startedAt: Date.parse(date), finishedAt: Date.parse(date) + 1, elapsedMs: 0, runningSince: null,
  status: 'completed', notes: '', exercises: [{ id: 'e' + n++, exerciseId: ex, name: 'Incline Dumbbell Press', muscleGroup: 'Chest', repMin: 8, repMax, videoUrl: '', notes: '', sets }],
})

describe('weeks', () => {
  it('numbers weeks from Week 47 on 11 Dec 2026', () => {
    expect(weekNumberForDate('2026-12-11')).toBe(47)
    expect(weekNumberForDate('2026-12-17')).toBe(47)
    expect(weekNumberForDate('2026-12-18')).toBe(48)
    expect(weekStartDate(48)).toBe('2026-12-18')
    expect(weekNumberForDate('2027-01-01')).toBe(50)
  })
})

describe('progression', () => {
  it('needs data with no history', () => expect(evaluateProgression([]).status).toBe('needs-data'))
  it('ignores warm-up sets and recommends when all working sets hit the top', () => {
    const s = sess('2026-12-11', [set(18, 5, true), set(24, 10), set(24, 10), set(24, 10)])
    const r = evaluateProgression(exerciseHistory([s], 'idp'), 3)
    expect(r.status).toBe('ready')
    expect(r.message).toContain('24 kg')
  })
  it('maintains when a set falls short', () => {
    const s = sess('2026-12-11', [set(24, 10), set(24, 9), set(24, 8)])
    expect(evaluateProgression(exerciseHistory([s], 'idp'), 3).status).toBe('maintain')
  })
  it('requires the planned number of working sets', () => {
    const s = sess('2026-12-11', [set(24, 10), set(24, 10), set(24, 10, false, false)])
    expect(evaluateProgression(exerciseHistory([s], 'idp'), 3).status).toBe('maintain')
  })
  it('detects decreased and increased performance', () => {
    const a = sess('2026-12-11', [set(24, 10), set(24, 9), set(24, 9)])
    const b = sess('2026-12-18', [set(24, 8), set(24, 8), set(24, 7)])
    expect(evaluateProgression(exerciseHistory([a, b], 'idp'), 3).status).toBe('decreased')
    const c = sess('2026-12-25', [set(26, 8), set(26, 8), set(26, 7)])
    expect(evaluateProgression(exerciseHistory([a, b, c], 'idp'), 3).status).toBe('increased')
  })
})

describe('volume and PRs', () => {
  it('volume excludes warm-ups and unfinished sets', () => {
    expect(sessionVolume(sess('2026-12-11', [set(18, 10, true), set(24, 10), set(24, 9), set(24, 8, false, false)]))).toBe(24 * 19)
  })
  it('first session is baseline, later improvements are PRs', () => {
    const a = sess('2026-12-11', [set(24, 10)]), b = sess('2026-12-18', [set(24, 11)]), c = sess('2026-12-25', [set(26, 6)]), e = sess('2027-01-01', [set(24, 12)])
    const prs = personalRecords([a, b, c, e])
    expect(prs.map((p) => p.kind)).toEqual(['reps', 'weight'])
  })
})

describe('reports', () => {
  it('only reports from recorded data and treats missing body values as missing', () => {
    const r = buildReport({ title: 'Week 47', from: '2026-12-11', to: '2026-12-17', planned: 3, sessions: [sess('2026-12-12', [set(24, 10), set(24, 10), set(24, 10)])], body: [{ id: '1', date: '2026-12-12', notes: '', waist: 90 }], cardio: [] })
    expect(r.completed).toBe(1)
    expect(r.weight).toBeUndefined()
    expect(r.recommendations.some((x) => x.includes('2 planned workouts missed'))).toBe(true)
    expect(r.recommendations.some((x) => x.includes('progression criteria met'))).toBe(true)
  })
  it('changeOver compares with an entry at least N days earlier', () => {
    const s = [{ date: '2026-12-01', value: 80 }, { date: '2026-12-10', value: 79 }, { date: '2026-12-12', value: 78.5 }]
    expect(changeOver(s, 7)?.delta).toBe(-1.5)
    expect(changeOver(s, 30)).toBeNull()
  })
})
