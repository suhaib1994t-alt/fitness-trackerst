import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'

/** Loads everything except photo blobs. Data is small for a single user. */
export function useAll() {
  return useLiveQuery(async () => {
    const [exercises, weeks, dayPlans, exercisePlans, sessions, body, cardio, recommendations] = await Promise.all([
      db.exercises.toArray(),
      db.weeks.orderBy('number').toArray(),
      db.dayPlans.toArray(),
      db.exercisePlans.toArray(),
      db.sessions.toArray(),
      db.body.orderBy('date').toArray(),
      db.cardio.orderBy('date').toArray(),
      db.recommendations.toArray(),
    ])
    return { exercises, weeks, dayPlans, exercisePlans, sessions, body, cardio, recommendations }
  })
}
export type AllData = NonNullable<ReturnType<typeof useAll>>
