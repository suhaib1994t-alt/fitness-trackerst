import { db, uid, setMeta, getMeta, type Exercise, type ExercisePlan, type PlannedSet } from './db'

const RULE = 'Increase weight once every working set reaches the top of the rep range with controlled form.'

type SeedEx = {
  name: string
  muscle: string
  equipment: string
  url: string
  repMin: number
  repMax: number
  repNote?: string
  sets: PlannedSet[]
}

const w = (...ws: number[]): PlannedSet[] => ws.map((weight) => ({ weight, warmup: false }))

export const WEEK47 = {
  number: 47,
  startDate: '2026-12-11',
  days: [
    {
      name: 'PUSH',
      focus: 'Chest, Shoulders, Triceps',
      exercises: [
        { name: 'Incline Dumbbell Press', muscle: 'Chest', equipment: 'Dumbbells', url: 'https://youtube.com/shorts/o7TvO377OqA', repMin: 8, repMax: 10, sets: [{ weight: 18, warmup: true }, ...w(24, 24, 24)] },
        { name: 'Chest Press Machine', muscle: 'Chest', equipment: 'Machine', url: 'https://youtube.com/shorts/hkU6fSHcslw', repMin: 8, repMax: 10, sets: w(20, 30, 35, 30) },
        { name: 'Shoulder Press Machine', muscle: 'Shoulders', equipment: 'Machine', url: 'https://youtube.com/shorts/PM1hB_2xNBU', repMin: 8, repMax: 10, sets: w(35, 35, 35) },
        { name: 'Lateral Raises', muscle: 'Shoulders', equipment: 'Machine / Cable', url: 'https://youtube.com/shorts/SgAoBdzYeqo', repMin: 10, repMax: 15, sets: w(35, 35, 35, 25, 25) },
        { name: 'Triceps Pushdown', muscle: 'Triceps', equipment: 'Cable', url: 'https://youtube.com/shorts/WjLJ7zIppXQ', repMin: 8, repMax: 12, sets: w(35, 35, 35) },
        { name: 'Overhead Triceps Extension', muscle: 'Triceps', equipment: 'Dumbbell', url: 'https://youtube.com/shorts/SfAxwNHfMyY', repMin: 12, repMax: 12, sets: w(16, 16, 16) },
      ] as SeedEx[],
    },
    {
      name: 'PULL',
      focus: 'Back, Biceps',
      exercises: [
        { name: 'Lat Pulldown', muscle: 'Back', equipment: 'Cable machine', url: 'https://youtube.com/shorts/5s6KGLTMgoI', repMin: 8, repMax: 10, sets: [...w(40, 50), { weight: 45, warmup: false, note: '45–50 kg' }, { weight: 45, warmup: false, note: '45–50 kg' }] },
        { name: 'Seated Cable Row', muscle: 'Back', equipment: 'Cable machine', url: 'https://youtube.com/shorts/LyZH4UGdDTc', repMin: 10, repMax: 10, sets: w(40, 50, 50, 50) },
        { name: 'One-Arm Dumbbell Row', muscle: 'Back', equipment: 'Dumbbell', url: 'https://youtube.com/shorts/jpi4reqwiKY', repMin: 10, repMax: 10, repNote: 'per side', sets: w(18, 16, 16) },
        { name: 'Face Pull', muscle: 'Rear delts', equipment: 'Cable', url: 'https://youtube.com/shorts/zQZ-6gd16XU', repMin: 12, repMax: 15, sets: w(14, 14, 14) },
        { name: 'Biceps Curl Machine', muscle: 'Biceps', equipment: 'Machine', url: 'https://youtube.com/shorts/CoL4zFdi_jI', repMin: 10, repMax: 10, sets: w(22.5, 22.5, 22.5) },
        { name: 'Hammer Curl', muscle: 'Biceps', equipment: 'Dumbbells', url: 'https://youtube.com/shorts/vm0zV_WQerE', repMin: 10, repMax: 12, sets: w(9, 9, 9) },
      ] as SeedEx[],
    },
    {
      name: 'LEGS + ABS',
      focus: 'Legs and Abs',
      exercises: [
        { name: 'Leg Press', muscle: 'Quads', equipment: 'Machine', url: 'https://youtube.com/shorts/EotSw18oR9w', repMin: 10, repMax: 10, sets: w(40, 45, 45, 45) },
        { name: 'Romanian Deadlift', muscle: 'Hamstrings', equipment: 'Dumbbells', url: 'https://youtube.com/shorts/oQwnGfZFfzw', repMin: 8, repMax: 10, sets: w(14, 14, 14, 14) },
        { name: 'Lying Leg Curl', muscle: 'Hamstrings', equipment: 'Machine', url: 'https://youtube.com/shorts/lGNeJsdqJwg', repMin: 12, repMax: 12, sets: w(30, 30, 30) },
        { name: 'Leg Extension', muscle: 'Quads', equipment: 'Machine', url: 'https://youtube.com/shorts/ZgmufzNpEPk', repMin: 12, repMax: 12, sets: w(30, 30, 30) },
        { name: 'Standing Calf Raise', muscle: 'Calves', equipment: 'Dumbbells / Machine', url: 'https://youtube.com/shorts/ADITZCcUyVo', repMin: 15, repMax: 15, sets: w(12, 12, 12, 12) },
        { name: 'Hanging Leg Raise', muscle: 'Abs', equipment: 'Bodyweight', url: 'https://youtube.com/shorts/KDbFKEScp1M', repMin: 12, repMax: 12, sets: [0, 0, 0].map(() => ({ weight: null, warmup: false })) },
      ] as SeedEx[],
    },
  ],
}

export const CARDIO_TARGET = '4–5 km brisk walking, or 20–30 min incline treadmill'
export const CARDIO_LINKS = [
  { label: 'Walking / cardio reference', url: 'https://www.facebook.com/share/r/19FAZkJgg7/' },
  { label: 'Treadmill demonstration', url: 'https://youtube.com/shorts/d5YiFNoiCa0' },
]

export async function seedIfEmpty() {
  if (await getMeta('seeded')) return
  await db.transaction('rw', [db.exercises, db.weeks, db.dayPlans, db.exercisePlans, db.meta], async () => {
    if ((await db.weeks.count()) > 0) return
    const weekId = uid()
    await db.weeks.add({ id: weekId, number: WEEK47.number, startDate: WEEK47.startDate, notes: '', createdAt: Date.now() })
    for (const [di, d] of WEEK47.days.entries()) {
      const dayId = uid()
      await db.dayPlans.add({ id: dayId, weekId, order: di + 1, name: d.name, focus: d.focus })
      for (const [ei, e] of d.exercises.entries()) {
        const ex: Exercise = { id: uid(), name: e.name, muscleGroup: e.muscle, equipment: e.equipment, videoUrl: e.url, progressionRule: RULE, notes: '' }
        await db.exercises.add(ex)
        const plan: ExercisePlan = {
          id: uid(), dayPlanId: dayId, exerciseId: ex.id, order: ei, repMin: e.repMin, repMax: e.repMax,
          repNote: e.repNote, sets: e.sets, progressionNote: '',
        }
        await db.exercisePlans.add(plan)
      }
    }
    await setMeta('seeded', true)
  })
}
