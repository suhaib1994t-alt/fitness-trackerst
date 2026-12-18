import { useState } from 'react'
import type { AllData } from '../lib/hooks'
import { Card, Header, Icon, Segmented, Badge, Empty } from '../components/ui'
import { go } from '../lib/router'
import { completedSorted, fmtDate, fmtDuration, sessionVolume, sessionCounts } from '../lib/logic'
import { duplicateWeek } from '../lib/actions'
import Cardio from './Cardio'

export default function Workouts({ d, tab }: { d: AllData; tab: string }) {
  const t = (['plan', 'history', 'cardio', 'library'].includes(tab) ? tab : 'plan') as 'plan' | 'history' | 'cardio' | 'library'
  return (
    <div className="page">
      <Header title="Workouts" />
      <Segmented
        value={t}
        onChange={(v) => go(v === 'plan' ? 'workouts' : `workouts/${v}`)}
        options={[
          { value: 'plan', label: 'Plans' },
          { value: 'history', label: 'History' },
          { value: 'cardio', label: 'Cardio' },
          { value: 'library', label: 'Exercises' },
        ]}
      />
      {t === 'plan' && <Plans d={d} />}
      {t === 'history' && <History d={d} />}
      {t === 'cardio' && <Cardio d={d} />}
      {t === 'library' && <Library d={d} />}
    </div>
  )
}

function Plans({ d }: { d: AllData }) {
  const weeks = [...d.weeks].reverse()
  const latest = weeks[0]
  return (
    <>
      {latest && (
        <button className="btn primary block" onClick={async () => go(`week/${await duplicateWeek(latest.id)}`)}>
          <Icon name="copy" size={18} /> New week from Week {latest.number}
        </button>
      )}
      {weeks.map((w) => {
        const days = d.dayPlans.filter((x) => x.weekId === w.id)
        const done = new Set(d.sessions.filter((s) => s.weekId === w.id && s.status === 'completed').map((s) => s.dayPlanId))
        return (
          <Card key={w.id} onClick={() => go(`week/${w.id}`)}>
            <div className="row between">
              <div>
                <h3>Week {w.number}</h3>
                <div className="muted">Starts {fmtDate(w.startDate, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</div>
              </div>
              <Badge tone={done.size === days.length && days.length ? 'good' : done.size ? 'accent' : 'muted'}>{done.size}/{days.length} done</Badge>
            </div>
            <div className="day-pills">
              {days.sort((a, b) => a.order - b.order).map((x) => (
                <span key={x.id} className={`day-pill ${done.has(x.id) ? 'done' : ''}`}>{x.name}</span>
              ))}
            </div>
          </Card>
        )
      })}
    </>
  )
}

function History({ d }: { d: AllData }) {
  const list = completedSorted(d.sessions).reverse()
  const weekNo = new Map(d.weeks.map((w) => [w.id, w.number]))
  if (!list.length) return <Empty>Completed workouts will appear here.</Empty>
  return (
    <>
      {list.map((s) => {
        const c = sessionCounts(s)
        return (
          <Card key={s.id} onClick={() => go(`session/${s.id}`)}>
            <div className="row between">
              <div>
                <div className="eyebrow">Week {weekNo.get(s.weekId)} · {fmtDate(s.date, { weekday: 'short', day: 'numeric', month: 'short' })}</div>
                <h3>{s.dayName}</h3>
              </div>
              <Icon name="chevron" />
            </div>
            <div className="muted">{fmtDuration(s.elapsedMs)} · {c.sets} sets · {c.reps} reps · {Math.round(sessionVolume(s)).toLocaleString()} kg volume</div>
          </Card>
        )
      })}
    </>
  )
}

function Library({ d }: { d: AllData }) {
  const [q, setQ] = useState('')
  const list = d.exercises.filter((e) => (e.name + e.muscleGroup).toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name))
  return (
    <>
      <input className="input" placeholder="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} />
      <Card>
        <ul className="list">
          {list.map((e) => (
            <li key={e.id} onClick={() => go(`exercise/${e.id}`)}>
              <div className="grow">
                <div>{e.name}</div>
                <div className="muted">{e.muscleGroup}{e.equipment ? ` · ${e.equipment}` : ''}</div>
              </div>
              <Icon name="chevron" />
            </li>
          ))}
        </ul>
      </Card>
    </>
  )
}
