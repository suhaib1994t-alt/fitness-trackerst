import { useState } from 'react'
import type { AllData } from '../lib/hooks'
import { Card, Header, Icon, Field, Segmented, Stat, Badge, Empty } from '../components/ui'
import { LineChart } from '../components/LineChart'
import { db, type Exercise } from '../lib/db'
import { evaluateProgression, exerciseHistory, fmtDate, fmtKg, personalRecords, STATUS_LABEL, summarizeSets, weekNumberForDate, type ProgressionStatus } from '../lib/logic'
import { go } from '../lib/router'
import { RecommendationCard } from './Insights'

export const statusTone = (s: ProgressionStatus) => (s === 'ready' ? 'good' : s === 'decreased' ? 'warn' : s === 'increased' ? 'accent' : 'muted') as 'good' | 'warn' | 'accent' | 'muted'

export default function ExercisePage({ d, id }: { d: AllData; id: string }) {
  const ex = d.exercises.find((e) => e.id === id)
  const [metric, setMetric] = useState<'weight' | 'reps' | 'volume'>('weight')
  const [editing, setEditing] = useState(false)
  if (!ex) return <div className="page"><Header title="Exercise not found" backTo="progress" /></div>
  const h = exerciseHistory(d.sessions, id)
  const planned = d.exercisePlans.filter((p) => p.exerciseId === id)
  const latestPlan = planned.sort((a, b) => {
    const wa = d.weeks.find((w) => w.id === d.dayPlans.find((x) => x.id === a.dayPlanId)?.weekId)?.number ?? 0
    const wb = d.weeks.find((w) => w.id === d.dayPlans.find((x) => x.id === b.dayPlanId)?.weekId)?.number ?? 0
    return wb - wa
  })[0]
  const status = evaluateProgression(h, latestPlan?.sets.filter((s) => !s.warmup).length)
  const bw = h.length > 0 && h.every((p) => p.top?.weight == null)
  const maxW = h.reduce((a, p) => Math.max(a, p.top?.weight ?? 0), 0)
  const best = h.reduce<typeof h[number] | undefined>((a, p) => (!a || (p.top?.weight ?? 0) * (p.top?.reps ?? 0) > (a.top?.weight ?? 0) * (a.top?.reps ?? 0) || (bw && (p.top?.reps ?? 0) > (a.top?.reps ?? 0)) ? p : a), undefined)
  const prs = personalRecords(d.sessions).filter((p) => p.exerciseId === id)
  const last = h[h.length - 1]
  const recs = d.recommendations.filter((r) => r.exerciseId === id).sort((a, b) => b.createdAt - a.createdAt)
  const series = h.map((p) => ({
    x: fmtDate(p.session.date),
    y: metric === 'weight' ? p.top?.weight ?? 0 : metric === 'reps' ? p.totalReps : p.volume,
    label: `${fmtDate(p.session.date, { weekday: 'short', day: 'numeric', month: 'short' })} · ${summarizeSets(p.ex.sets)}`,
  }))

  return (
    <div className="page">
      <Header backTo="progress" sub={`${ex.muscleGroup}${ex.equipment ? ` · ${ex.equipment}` : ''}`} title={ex.name}
        right={<button className="icon-btn" onClick={() => setEditing(!editing)} aria-label="Edit exercise"><Icon name="edit" /></button>} />
      {ex.videoUrl && <a className="btn ghost block" href={ex.videoUrl} target="_blank" rel="noreferrer"><Icon name="video" size={18} /> Watch demonstration</a>}
      {editing && <EditExercise ex={ex} onDone={() => setEditing(false)} />}

      <Card>
        <div className="row between"><h3>Progression</h3><Badge tone={statusTone(status.status)}>{STATUS_LABEL[status.status]}</Badge></div>
        <p className="small">{status.message}</p>
        <div className="muted small">Rule: {latestPlan?.progressionNote || ex.progressionRule}</div>
      </Card>
      {recs.filter((r) => r.status === 'pending' || r.status === 'postponed').map((r) => <RecommendationCard key={r.id} r={r} d={d} />)}

      <div className="grid2">
        <Card><Stat label="Last performance" value={last ? summarizeSets(last.ex.sets) : '—'} sub={last ? fmtDate(last.session.date) : 'not logged yet'} tone="muted" /></Card>
        <Card><Stat label={bw ? 'Best reps' : 'Heaviest'} value={bw ? (best?.top?.reps ?? '—') : maxW ? fmtKg(maxW) : '—'} sub={best ? `Best set ${fmtKg(best.top?.weight)} × ${best.top?.reps}` : undefined} tone="muted" /></Card>
      </div>

      <Card>
        <h3>History</h3>
        <Segmented value={metric} onChange={setMetric} options={[{ value: 'weight', label: 'Top weight' }, { value: 'reps', label: 'Total reps' }, { value: 'volume', label: 'Volume' }]} />
        <LineChart data={series} unit={metric === 'reps' ? ' reps' : ' kg'} />
        {h.length ? (
          <table className="table">
            <thead><tr><th>Week</th><th>Date</th><th>Working sets</th></tr></thead>
            <tbody>
              {[...h].reverse().map((p) => (
                <tr key={p.session.id + p.ex.id} onClick={() => go(`session/${p.session.id}`)}>
                  <td>{d.weeks.find((w) => w.id === p.session.weekId)?.number ?? weekNumberForDate(p.session.date)}</td>
                  <td>{fmtDate(p.session.date)}</td>
                  <td>{summarizeSets(p.ex.sets)}{prs.some((x) => x.sessionId === p.session.id) && <> <Icon name="trophy" size={14} /></>}{p.ex.notes && <div className="muted small">{p.ex.notes}</div>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <Empty>No sessions logged yet.</Empty>}
      </Card>

      {recs.some((r) => r.status === 'accepted' || r.status === 'rejected') && (
        <Card>
          <h3>Past suggestions</h3>
          <ul className="list compact">
            {recs.filter((r) => r.status === 'accepted' || r.status === 'rejected').map((r) => (
              <li key={r.id}><div className="grow">{fmtDate(new Date(r.createdAt).toISOString().slice(0, 10))} at {fmtKg(r.weight)}<div className="muted">{r.status === 'accepted' ? `Accepted${r.newWeight != null ? `, moved to ${fmtKg(r.newWeight)}` : ''}` : 'Rejected'}</div></div></li>
            ))}
          </ul>
        </Card>
      )}
      {ex.notes && <Card><h3>Notes</h3><p className="pre">{ex.notes}</p></Card>}
    </div>
  )
}

function EditExercise({ ex, onDone }: { ex: Exercise; onDone: () => void }) {
  const [v, setV] = useState(ex)
  const f = (k: keyof Exercise, label: string, multi = false) => (
    <Field label={label}>
      {multi ? <textarea className="input" rows={2} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
        : <input className="input" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />}
    </Field>
  )
  return (
    <Card>
      {f('name', 'Name')}
      <div className="grid2">{f('muscleGroup', 'Muscle group')}{f('equipment', 'Equipment')}</div>
      {f('videoUrl', 'Demonstration URL')}
      {f('progressionRule', 'Progression rule', true)}
      {f('notes', 'Notes', true)}
      <button className="btn primary block" onClick={async () => { await db.exercises.put(v); onDone() }}>Save</button>
    </Card>
  )
}
