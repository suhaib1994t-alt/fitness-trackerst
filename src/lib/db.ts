import Dexie, { type EntityTable } from 'dexie'

export type ID = string
export const uid = (): ID =>
  (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36))

export interface Exercise {
  id: ID
  name: string
  muscleGroup: string
  equipment: string
  videoUrl: string
  progressionRule: string
  notes: string
}

/** One planned set. weight null = bodyweight. */
export interface PlannedSet {
  weight: number | null
  warmup: boolean
  /** free-text weight note kept from the original program, e.g. "45–50 kg" */
  note?: string
}

export interface Week {
  id: ID
  number: number
  startDate: string // YYYY-MM-DD
  notes: string
  createdAt: number
}

export interface DayPlan {
  id: ID
  weekId: ID
  order: number
  name: string // PUSH
  focus: string // Chest, Shoulders, Triceps
}

export interface ExercisePlan {
  id: ID
  dayPlanId: ID
  exerciseId: ID
  order: number
  repMin: number
  repMax: number
  repNote?: string // "per side"
  sets: PlannedSet[]
  progressionNote: string
}

export interface SetRecord {
  id: ID
  weight: number | null
  reps: number | null
  warmup: boolean
  done: boolean
}

export interface SessionExercise {
  id: ID
  exerciseId: ID
  exercisePlanId?: ID
  name: string
  muscleGroup: string
  repMin: number
  repMax: number
  repNote?: string
  videoUrl: string
  notes: string
  sets: SetRecord[]
}

export type SessionStatus = 'active' | 'paused' | 'completed' | 'cancelled'

export interface WorkoutSession {
  id: ID
  weekId: ID
  dayPlanId: ID
  dayName: string
  focus: string
  date: string // YYYY-MM-DD
  startedAt: number
  finishedAt?: number
  /** milliseconds accumulated while not running */
  elapsedMs: number
  /** timestamp when the current run started (null if paused) */
  runningSince: number | null
  status: SessionStatus
  notes: string
  exercises: SessionExercise[]
}

export interface BodyEntry {
  id: ID
  date: string
  weight?: number
  waist?: number
  belly?: number
  chest?: number
  arm?: number
  thigh?: number
  bodyFat?: number
  notes: string
}

export interface Photo {
  id: ID
  date: string
  blob: Blob
  note: string
}

export const CARDIO_TYPES = [
  'Outdoor walking',
  'Treadmill walking',
  'Incline treadmill',
  'Running',
  'Cycling',
  'Other cardio',
] as const

export interface CardioSession {
  id: ID
  date: string
  activity: string
  durationMin: number
  distanceKm?: number
  incline?: number
  speed?: number
  calories?: number
  notes: string
}

export type RecStatus = 'pending' | 'accepted' | 'rejected' | 'postponed'
export interface Recommendation {
  id: ID
  exerciseId: ID
  sessionId: ID
  createdAt: number
  weight: number | null
  message: string
  status: RecStatus
  decidedAt?: number
  newWeight?: number
}

export interface Meta {
  key: string
  value: unknown
}

export const db = new Dexie('fitness-tracker') as Dexie & {
  exercises: EntityTable<Exercise, 'id'>
  weeks: EntityTable<Week, 'id'>
  dayPlans: EntityTable<DayPlan, 'id'>
  exercisePlans: EntityTable<ExercisePlan, 'id'>
  sessions: EntityTable<WorkoutSession, 'id'>
  body: EntityTable<BodyEntry, 'id'>
  photos: EntityTable<Photo, 'id'>
  cardio: EntityTable<CardioSession, 'id'>
  recommendations: EntityTable<Recommendation, 'id'>
  meta: EntityTable<Meta, 'key'>
}

db.version(1).stores({
  exercises: 'id, name',
  weeks: 'id, number',
  dayPlans: 'id, weekId',
  exercisePlans: 'id, dayPlanId, exerciseId',
  sessions: 'id, weekId, dayPlanId, date, status, startedAt',
  body: 'id, date',
  photos: 'id, date',
  cardio: 'id, date',
  recommendations: 'id, exerciseId, status',
  meta: 'key',
})

export const TABLES = [
  'exercises',
  'weeks',
  'dayPlans',
  'exercisePlans',
  'sessions',
  'body',
  'photos',
  'cardio',
  'recommendations',
  'meta',
] as const

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await db.meta.get(key))?.value as T | undefined
}
export async function setMeta(key: string, value: unknown) {
  await db.meta.put({ key, value })
}
