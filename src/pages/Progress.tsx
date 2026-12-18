import { useState } from 'react'
import type { AllData } from '../lib/hooks'
import { Card, Header, Icon, Stat, Segmented, Badge, Empty } from '../components/ui'
import { LineChart } from '../components/LineChart'
import { completedSorted, evaluateProgression, exerciseHistory, fmtKg, personalRecords, sessionCounts, sessionVolume, STATUS_LABEL, summarizeSets, weekNumberForDate, todayISO } from '../lib/logic'
import { go } from '../lib/router'
import { statusTone } from './ExercisePage'

export default function Progress({ d }: { d: AllData }) {
  const [range, setRange] = useState<'4' | '12' | 'all'>('12')
  const done = completedSorted(d.sessions)
  const cur = weekNumberForDate(todayISO())
  const minW = range === 'all' ? -Infinity : cur - Number(range) + 1
  const inRange = done.filter((s) => weekNumberForDate(s.date) >= minW)
  const vol = inRange.reduce((a, s) => a + sessionVolume(s), 0)
  const counts = inRange.reduce((a, s) => { const c = sessionCounts(s); return { sets: a.sets + c.sets, reps: a.reps + c.reps } }, { sets: 0, reps: 0 })
  const prs = personalRecords(d.sessions).filter((p) => weekNumberForDate(p.date) >= minW)
  const firstWeek = Math.max(minW, Math.min(...done.map((s) => weekNumberForDate(s.date)), cur))
  const weeksSpan = Math.max(1, cur - firstWeek + 1)

  // weekly volume series
  const byWeek = new Map<number, number>()
  for (const s of inRange) byWeek.set(weekNumberForDate(s.date), (byWeek.get(weekNumberForDate(s.date)) ?? 0) + sessionVolume(s))
  const volSeries = [...byWeek.entries()].sort((a, b) => a[0] - b[0]).map(([w, v]) => ({ x: `W${w}`, y: Math.round(v), label: `Week ${w}` }))

  // exercises grouped by day, ordered like the latest plan
  const latestWeek = d.weeks[d.weeks.length - 1]
  const days = d.dayPlans.filter((x) => x.weekId === latestWeek?.id).sort((a, b) => a.order - b.order)
  const seen = new Set<string>()
  const groups: { name: string; items: { id: string; planned?: number }[] }[] = days.map((day) => ({
    name: day.name,
    items: d.exercisePlans.filter((p) => p.dayPlanId === day.id).sort((a, b) => a.order - b.order).map((p) => { seen.add(p.exerciseId); return { id: p.exerciseId, planned: p.sets.filter((s) => !s.warmup).length } }),
  }))
  const other = d.exercises.filter((e) => !seen.has(e.id) && exerciseHistory(d.sessions, e.id).length).map((e) => ({ id: e.id, planned: undefined }))
  if (other.length) groups.push({ name: 'Other', items: other })

  return (
    <div className="page">
      <Header title="Progress" />
      <Segmented value={range} onChange={setRange} options={[{ value: '4', label: '4 weeks' }, { value: '12', label: '12 weeks' }, { value: 'all', label: 'All time' }]} />
      <div className="grid2">
        <Card><Stat label="Workouts" value={inRange.length} sub={`${(inRange.length / weeksSpan).toFixed(1)} per week`} tone="muted" /></Card>
        <Card><Stat label="Total volume" value={`${Math.round(vol).toLocaleString()}`} sub="kg, working sets" tone="muted" /></Card>
        <Card><Stat label="Sets / reps" value={`${counts.sets} / ${counts.reps}`} /></Card>
        <Card><Stat label="Personal records" value={prs.length} /></Card>
      </div>
      <Card>
        <h3>Weekly training volume</h3>
        <LineChart data={volSeries} unit=" kg" format={(v) => Math.round(v).toLocaleString()} />
      </Card>
      {!done.length && <Empty>Finish your first workout to start seeing progress.</Empty>}
      {groups.map((g) => (
        <Card key={g.name}>
          <h3>{g.name}</h3>
          <ul className="list">
            {g.items.map(({ id, planned }) => {
              const ex = d.exercises.find((e) => e.id === id)
              const h = exerciseHistory(d.sessions, id)
              const st = evaluateProgression(h, planned)
              const last = h[h.length - 1]
              const maxW = h.reduce((a, p) => Math.max(a, p.top?.weight ?? 0), 0)
              return (
                <li key={id} onClick={() => go(`exercise/${id}`)}>
                  <div className="grow">
                    <div>{ex?.name}</div>
                    <div className="muted">{last ? `${summarizeSets(last.ex.sets)}${maxW ? ` · best ${fmtKg(maxW)}` : ''}` : 'Not logged yet'}</div>
                  </div>
                  <Badge tone={statusTone(st.status)}>{STATUS_LABEL[st.status].replace(' current weight', '').replace(' for progression', '').replace(' training data', ' data')}</Badge>
                  <Icon name="chevron" size={16} />
                </li>
              )
            })}
          </ul>
        </Card>
      ))}
    </div>
  )
}
