import { useState } from 'react'
import type { AllData } from '../lib/hooks'
import { Card, Header, Icon, Sheet, Field, NumField, Badge, Empty } from '../components/ui'
import { go } from '../lib/router'
import { db, uid, type ExercisePlan, type DayPlan, type Exercise } from '../lib/db'
import { fmtDate, fmtKg } from '../lib/logic'
import { duplicateWeek, deleteWeek, startWorkout } from '../lib/actions'

export function planSummary(p: ExercisePlan) {
  const work = p.sets.filter((s) => !s.warmup)
  const warm = p.sets.filter((s) => s.warmup)
  const reps = p.repMin === p.repMax ? `${p.repMax}` : `${p.repMin}–${p.repMax}`
  const weights = work.map((s) => s.note ?? (s.weight == null ? 'BW' : String(s.weight)))
  const allSame = weights.every((x) => x === weights[0])
  const wtxt = work.length ? (allSame ? (work[0].weight == null && !work[0].note ? 'Bodyweight' : `${weights[0].replace(' kg', '')} kg`) : `${weights.join(' / ')} kg`) : ''
  return {
    line: `${work.length} × ${reps}${p.repNote ? ` ${p.repNote}` : ''}`,
    weights: (warm.length ? `${warm.map((s) => fmtKg(s.weight)).join(', ')} warm-up · ` : '') + wtxt,
  }
}

export default function WeekPage({ d, id }: { d: AllData; id: string }) {
  const week = d.weeks.find((w) => w.id === id)
  const [editPlan, setEditPlan] = useState<ExercisePlan | null>(null)
  const [addTo, setAddTo] = useState<DayPlan | null>(null)
  const [editDay, setEditDay] = useState<DayPlan | null>(null)
  if (!week) return <div className="page"><Header title="Week not found" backTo="workouts" /></div>
  const days = d.dayPlans.filter((x) => x.weekId === id).sort((a, b) => a.order - b.order)
  const ex = new Map(d.exercises.map((e) => [e.id, e]))
  const doneDays = new Set(d.sessions.filter((s) => s.weekId === id && s.status === 'completed').map((s) => s.dayPlanId))
  const hasSessions = d.sessions.some((s) => s.weekId === id)

  const move = async (day: DayPlan, p: ExercisePlan, dir: -1 | 1) => {
    const list = d.exercisePlans.filter((x) => x.dayPlanId === day.id).sort((a, b) => a.order - b.order)
    const i = list.findIndex((x) => x.id === p.id), j = i + dir
    if (j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
    await db.transaction('rw', db.exercisePlans, async () => { for (const [k, x] of list.entries()) await db.exercisePlans.update(x.id, { order: k }) })
  }

  return (
    <div className="page">
      <Header backTo="workouts" sub={`Starts ${fmtDate(week.startDate, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}`} title={`Week ${week.number}`} />
      <p className="muted small">Changes here only affect Week {week.number}. Logged workouts keep exactly what you did.</p>
      {days.map((day) => {
        const plans = d.exercisePlans.filter((p) => p.dayPlanId === day.id).sort((a, b) => a.order - b.order)
        return (
          <Card key={day.id}>
            <div className="row between">
              <div>
                <div className="eyebrow">Day {day.order}</div>
                <h2 onClick={() => setEditDay(day)} className="tappable-text">{day.name} <Icon name="edit" size={14} /></h2>
                <div className="muted">{day.focus}</div>
              </div>
              {doneDays.has(day.id) ? <Badge tone="good">Done</Badge> : (
                <button className="btn primary sm" onClick={async () => go(`session/${await startWorkout(day.id)}`)}><Icon name="play" size={14} /> Start</button>
              )}
            </div>
            <ul className="plan-list">
              {plans.map((p, i) => {
                const e = ex.get(p.exerciseId)
                const s = planSummary(p)
                return (
                  <li key={p.id}>
                    <div className="grow" onClick={() => setEditPlan(p)}>
                      <div className="strong">{e?.name}</div>
                      <div className="muted">{s.line} · {s.weights}</div>
                    </div>
                    {e?.videoUrl && <a className="icon-btn sm" href={e.videoUrl} target="_blank" rel="noreferrer" aria-label={`Watch ${e.name}`}><Icon name="video" size={18} /></a>}
                    <div className="reorder">
                      <button className="icon-btn xs" disabled={i === 0} onClick={() => move(day, p, -1)} aria-label="Move up"><Icon name="up" size={16} /></button>
                      <button className="icon-btn xs" disabled={i === plans.length - 1} onClick={() => move(day, p, 1)} aria-label="Move down"><Icon name="down" size={16} /></button>
                    </div>
                  </li>
                )
              })}
            </ul>
            <button className="btn ghost block" onClick={() => setAddTo(day)}><Icon name="plus" size={16} /> Add exercise</button>
          </Card>
        )
      })}
      <button className="btn ghost block" onClick={async () => {
        const order = (days[days.length - 1]?.order ?? 0) + 1
        await db.dayPlans.add({ id: uid(), weekId: id, order, name: `Day ${order}`, focus: '' })
      }}><Icon name="plus" size={16} /> Add workout day</button>
      <button className="btn ghost block" onClick={async () => go(`week/${await duplicateWeek(id)}`)}><Icon name="copy" size={16} /> Copy to a new week</button>
      {!hasSessions && d.weeks.length > 1 && (
        <button className="btn danger-ghost block" onClick={async () => {
          if (!confirm(`Delete Week ${week.number}? It has no logged workouts.`)) return
          try { await deleteWeek(id); go('workouts') } catch (e) { alert((e as Error).message) }
        }}><Icon name="trash" size={16} /> Delete this week</button>
      )}

      <PlanSheet plan={editPlan} exercise={editPlan ? ex.get(editPlan.exerciseId) : undefined} onClose={() => setEditPlan(null)} />
      <AddExerciseSheet day={addTo} d={d} onClose={() => setAddTo(null)} />
      <DaySheet day={editDay} onClose={() => setEditDay(null)} />
    </div>
  )
}

function DaySheet({ day, onClose }: { day: DayPlan | null; onClose: () => void }) {
  const [v, setV] = useState(day)
  const [k, setK] = useState(day?.id)
  if (day?.id !== k) { setK(day?.id); setV(day) }
  if (!v) return null
  return (
    <Sheet open={!!day} onClose={onClose} title="Edit workout day">
      <Field label="Name"><input className="input" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
      <Field label="Muscle groups"><input className="input" value={v.focus} onChange={(e) => setV({ ...v, focus: e.target.value })} /></Field>
      <button className="btn primary block" onClick={async () => { await db.dayPlans.put(v); onClose() }}>Save</button>
      <button className="btn danger-ghost block" onClick={async () => {
        if (await db.sessions.where('dayPlanId').equals(v.id).count()) return alert('This day has logged workouts, so it is kept to preserve your history.')
        if (!confirm(`Remove ${v.name} from this week?`)) return
        await db.exercisePlans.where('dayPlanId').equals(v.id).delete(); await db.dayPlans.delete(v.id); onClose()
      }}>Remove day</button>
    </Sheet>
  )
}

function PlanSheet({ plan, exercise, onClose }: { plan: ExercisePlan | null; exercise?: Exercise; onClose: () => void }) {
  const [p, setP] = useState(plan)
  const [k, setK] = useState(plan?.id)
  if (plan?.id !== k) { setK(plan?.id); setP(plan) }
  if (!p) return null
  const setSet = (i: number, patch: Partial<ExercisePlan['sets'][number]>) => setP({ ...p, sets: p.sets.map((s, j) => (j === i ? { ...s, ...patch } : s)) })
  return (
    <Sheet open={!!plan} onClose={onClose} title={exercise?.name ?? 'Exercise'}>
      <div className="grid2">
        <Field label="Reps from"><NumField className="input" value={p.repMin} onChange={(v) => setP({ ...p, repMin: v ?? 1 })} inputMode="numeric" /></Field>
        <Field label="Reps to"><NumField className="input" value={p.repMax} onChange={(v) => setP({ ...p, repMax: v ?? 1 })} inputMode="numeric" /></Field>
      </div>
      <Field label="Rep note (optional)"><input className="input" placeholder="e.g. per side" value={p.repNote ?? ''} onChange={(e) => setP({ ...p, repNote: e.target.value || undefined })} /></Field>
      <div className="field"><span>Sets and target weight (kg, empty = bodyweight)</span></div>
      {p.sets.map((s, i) => (
        <div key={i} className="row gap set-edit">
          <span className="set-no">{i + 1}</span>
          <NumField className="input" value={s.weight} onChange={(v) => setSet(i, { weight: v ?? null, note: undefined })} placeholder="BW" label={`Set ${i + 1} weight`} />
          <button className={`chip ${s.warmup ? 'on warm' : ''}`} onClick={() => setSet(i, { warmup: !s.warmup })}>{s.warmup ? 'Warm-up' : 'Working'}</button>
          <button className="icon-btn sm" aria-label="Remove set" onClick={() => setP({ ...p, sets: p.sets.filter((_, j) => j !== i) })}><Icon name="x" size={16} /></button>
        </div>
      ))}
      {p.sets.some((s) => s.note) && <div className="muted small">Original notes: {p.sets.map((s) => s.note).filter(Boolean).join(', ')}</div>}
      <button className="btn ghost block" onClick={() => setP({ ...p, sets: [...p.sets, { ...(p.sets[p.sets.length - 1] ?? { weight: null, warmup: false }), warmup: false }] })}><Icon name="plus" size={16} /> Add set</button>
      <Field label="Progression instructions"><textarea className="input" rows={2} value={p.progressionNote} placeholder={exercise?.progressionRule} onChange={(e) => setP({ ...p, progressionNote: e.target.value })} /></Field>
      <button className="btn primary block" onClick={async () => { await db.exercisePlans.put({ ...p, repMax: Math.max(p.repMax, p.repMin) }); onClose() }}>Save</button>
      {exercise && <button className="btn ghost block" onClick={() => go(`exercise/${exercise.id}`)}>Exercise profile and history</button>}
      <button className="btn danger-ghost block" onClick={async () => { if (confirm('Remove this exercise from this day?')) { await db.exercisePlans.delete(p.id); onClose() } }}><Icon name="trash" size={16} /> Remove from day</button>
    </Sheet>
  )
}

function AddExerciseSheet({ day, d, onClose }: { day: DayPlan | null; d: AllData; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [nu, setNu] = useState({ name: '', muscleGroup: '', equipment: '', videoUrl: '' })
  if (!day) return null
  const add = async (exerciseId: string) => {
    const order = d.exercisePlans.filter((p) => p.dayPlanId === day.id).length
    await db.exercisePlans.add({ id: uid(), dayPlanId: day.id, exerciseId, order, repMin: 8, repMax: 10, sets: [0, 0, 0].map(() => ({ weight: null, warmup: false })), progressionNote: '' })
    setQ(''); onClose()
  }
  const list = d.exercises.filter((e) => e.name.toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name))
  return (
    <Sheet open onClose={onClose} title={`Add to ${day.name}`}>
      <input className="input" placeholder="Search library" value={q} onChange={(e) => setQ(e.target.value)} />
      <ul className="list compact">
        {list.map((e) => <li key={e.id} onClick={() => add(e.id)}><div className="grow">{e.name}<div className="muted">{e.muscleGroup}</div></div><Icon name="plus" size={18} /></li>)}
        {!list.length && <Empty>No match. Create it below.</Empty>}
      </ul>
      <h3>New exercise</h3>
      <Field label="Name"><input className="input" value={nu.name} onChange={(e) => setNu({ ...nu, name: e.target.value })} /></Field>
      <div className="grid2">
        <Field label="Muscle group"><input className="input" value={nu.muscleGroup} onChange={(e) => setNu({ ...nu, muscleGroup: e.target.value })} /></Field>
        <Field label="Equipment"><input className="input" value={nu.equipment} onChange={(e) => setNu({ ...nu, equipment: e.target.value })} /></Field>
      </div>
      <Field label="Demonstration URL"><input className="input" type="url" value={nu.videoUrl} onChange={(e) => setNu({ ...nu, videoUrl: e.target.value })} /></Field>
      <button className="btn primary block" disabled={!nu.name.trim()} onClick={async () => {
        const id = uid()
        await db.exercises.add({ id, ...nu, name: nu.name.trim(), progressionRule: 'Increase weight once every working set reaches the top of the rep range with controlled form.', notes: '' })
        setNu({ name: '', muscleGroup: '', equipment: '', videoUrl: '' })
        await add(id)
      }}>Create and add</button>
    </Sheet>
  )
}
