import { useState } from 'react'
import type { AllData } from '../lib/hooks'
import { Card, Header, Segmented, Stat, Icon, NumField, signed, Badge, Empty } from '../components/ui'
import type { Recommendation } from '../lib/db'
import { decideRecommendation } from '../lib/actions'
import { addDays, buildReport, fmtDate, fmtKg, todayISO, weekNumberForDate, weekStartDate, type Report } from '../lib/logic'
import { go } from '../lib/router'

export function RecommendationCard({ r, d }: { r: Recommendation; d: AllData }) {
  const ex = d.exercises.find((e) => e.id === r.exerciseId)
  const [w, setW] = useState<number | undefined>(r.weight != null ? r.weight + (r.weight >= 20 ? 2.5 : 1) : undefined)
  const decided = r.status === 'accepted' || r.status === 'rejected'
  return (
    <Card className="rec-card">
      <div className="row between">
        <div className="eyebrow">Progression suggestion</div>
        <Badge tone={r.status === 'accepted' ? 'good' : r.status === 'rejected' ? 'muted' : r.status === 'postponed' ? 'warn' : 'accent'}>
          {r.status === 'pending' ? 'Needs your decision' : r.status[0].toUpperCase() + r.status.slice(1)}
        </Badge>
      </div>
      <h3 className="tappable-text" onClick={() => go(`exercise/${r.exerciseId}`)}>{ex?.name}</h3>
      <p>{r.message}</p>
      {r.status === 'accepted' && r.newWeight != null && <p className="muted small">Accepted: plan updated to {fmtKg(r.newWeight)} in your latest week.</p>}
      {!decided && (
        <>
          {r.weight != null && (
            <div className="row gap center">
              <span className="muted">New weight</span>
              <NumField className="input sm" value={w} onChange={setW} label="New weight in kg" />
              <span className="muted">kg</span>
            </div>
          )}
          <div className="row gap">
            <button className="btn primary grow sm" disabled={r.weight != null && !w} onClick={() => decideRecommendation(r, 'accepted', r.weight != null ? w : undefined)}>Accept</button>
            {r.status !== 'postponed' && <button className="btn ghost grow sm" onClick={() => decideRecommendation(r, 'postponed')}>Later</button>}
            <button className="btn ghost grow sm" onClick={() => decideRecommendation(r, 'rejected')}>Reject</button>
          </div>
          <div className="muted small">Nothing changes unless you accept. Accepting updates only your latest week's plan.</div>
        </>
      )}
    </Card>
  )
}

export default function Insights({ d }: { d: AllData }) {
  const [mode, setMode] = useState<'week' | 'month'>('week')
  // weekly reports follow training weeks (Week 47, 48, ...), so a late week still reports its own workouts
  const weekNos = d.weeks.map((w) => w.number)
  const withSessions = d.weeks.filter((w) => d.sessions.some((s) => s.weekId === w.id && s.status === 'completed'))
  const defaultWeek = withSessions[withSessions.length - 1]?.number ?? weekNos[0] ?? weekNumberForDate(todayISO())
  const [wk, setWk] = useState(defaultWeek)
  const now = new Date()
  const [mo, setMo] = useState({ y: now.getFullYear(), m: now.getMonth() })
  const open = d.recommendations.filter((r) => r.status === 'pending' || r.status === 'postponed').sort((a, b) => b.createdAt - a.createdAt)

  const daysPlannedIn = (from: string, to: string) => {
    // planned = days in weeks whose start date falls in the range
    const ws = d.weeks.filter((w) => w.startDate >= from && w.startDate <= to)
    return ws.reduce((a, w) => a + d.dayPlans.filter((x) => x.weekId === w.id).length, 0)
  }

  let report: Report, prevReport: Report | undefined
  if (mode === 'week') {
    const week = d.weeks.find((w) => w.number === wk)
    const from = week?.startDate ?? weekStartDate(wk), to = addDays(from, 6)
    const planned = d.dayPlans.filter((x) => x.weekId === week?.id).length
    report = buildReport({ title: `Week ${wk}`, from, to, planned, includeSession: (s) => s.weekId === week?.id, sessions: d.sessions, body: d.body, cardio: d.cardio })
  } else {
    const from = `${mo.y}-${String(mo.m + 1).padStart(2, '0')}-01`
    const end = new Date(mo.y, mo.m + 1, 0)
    const to = todayISO(end)
    const label = new Date(mo.y, mo.m, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
    report = buildReport({ title: label, from, to, planned: daysPlannedIn(from, to) || 0, sessions: d.sessions, body: d.body, cardio: d.cardio })
    const pf = new Date(mo.y, mo.m - 1, 1), pt = new Date(mo.y, mo.m, 0)
    prevReport = buildReport({ title: '', from: todayISO(pf), to: todayISO(pt), planned: daysPlannedIn(todayISO(pf), todayISO(pt)), sessions: d.sessions, body: d.body, cardio: d.cardio })
  }

  const shift = (n: number) => {
    if (mode === 'week') setWk((w) => { const i = weekNos.indexOf(w) + n; return weekNos[Math.min(weekNos.length - 1, Math.max(0, i))] ?? w })
    else setMo(({ y, m }) => { const t = new Date(y, m + n, 1); return t > now ? { y, m } : { y: t.getFullYear(), m: t.getMonth() } })
  }

  return (
    <div className="page">
      <Header title="Insights" />
      {open.length > 0 && (
        <>
          <h3 className="section">Suggestions to review</h3>
          {open.map((r) => <RecommendationCard key={r.id} r={r} d={d} />)}
        </>
      )}
      <Segmented value={mode} onChange={setMode} options={[{ value: 'week', label: 'Weekly' }, { value: 'month', label: 'Monthly' }]} />
      <div className="row between pager">
        <button className="icon-btn" onClick={() => shift(-1)} aria-label="Previous"><Icon name="back" /></button>
        <div className="center-text">
          <h2>{report.title}</h2>
          <div className="muted small">{fmtDate(report.from)} – {fmtDate(report.to)}</div>
        </div>
        <button className="icon-btn flip" onClick={() => shift(1)} aria-label="Next"><Icon name="back" /></button>
      </div>
      <ReportView r={report} prev={prevReport} monthly={mode === 'month'} />
    </div>
  )
}

function ReportView({ r, prev, monthly }: { r: Report; prev?: Report; monthly: boolean }) {
  const nothing = !r.completed && !r.cardio.count && !r.weight && !r.measurements.length
  const cmp = (a: number, b?: number, unit = '') => (prev && b != null ? `${signed(a - b, 0)}${unit} vs last month` : undefined)
  return (
    <>
      <Card>
        <div className="stats3">
          <Stat label="Sessions" value={r.planned ? `${r.completed}/${r.planned}` : r.completed} sub={monthly ? cmp(r.completed, prev?.completed) : r.planned ? `${Math.round((r.completed / r.planned) * 100)}% done` : undefined} tone="muted" />
          <Stat label="Volume" value={Math.round(r.volume).toLocaleString()} sub={monthly ? cmp(Math.round(r.volume), prev && Math.round(prev.volume), ' kg') : 'kg, working sets'} tone="muted" />
          <Stat label="Sets / reps" value={`${r.sets}/${r.reps}`} />
        </div>
        {monthly && r.planned > 0 && <div className="muted small">Training consistency: {Math.round((r.completed / r.planned) * 100)}% of planned sessions.</div>}
      </Card>
      {nothing && <Empty>No workouts, cardio or measurements recorded in this period yet. Reports only use what you log.</Empty>}

      {(r.improved.length + r.unchanged.length + r.decreased.length > 0) && (
        <Card>
          <h3>Exercise performance</h3>
          <div className="muted small">Compared with each exercise's previous session.</div>
          <Group title="Improved" tone="good" items={r.improved} />
          <Group title="Unchanged" tone="muted" items={r.unchanged} />
          <Group title="Decreased" tone="warn" items={r.decreased} />
        </Card>
      )}
      {monthly && r.exerciseRanges.length > 0 && (
        <Card>
          <h3>Strength development</h3>
          <table className="table">
            <thead><tr><th>Exercise</th><th>Start</th><th>Latest</th></tr></thead>
            <tbody>{r.exerciseRanges.map((x) => <tr key={x.name}><td>{x.name}</td><td>{x.first}</td><td>{x.last}{x.delta ? <span className={x.delta > 0 ? 'good' : 'warn'}> ({signed(x.delta)})</span> : null}</td></tr>)}</tbody>
          </table>
        </Card>
      )}
      <Card>
        <h3>Personal records</h3>
        {r.prs.length ? <ul className="list compact">{r.prs.map((p, i) => <li key={i}><Icon name="trophy" /><div className="grow">{p.name}: {fmtKg(p.weight)} × {p.reps}<div className="muted">{fmtDate(p.date)} · {p.kind === 'weight' ? 'heaviest weight' : 'most reps at top weight'}</div></div></li>)}</ul>
          : <div className="muted">No new records in this period.</div>}
      </Card>
      <Card>
        <h3>Body and cardio</h3>
        <ul className="list compact">
          <li><Icon name="body" /><div className="grow">Body weight<div className="muted">{r.weight ? `${fmtKg(r.weight.start)} → ${fmtKg(r.weight.end)} (${signed(r.weight.delta)} kg)` : 'Not enough entries to compare'}</div></div></li>
          {r.measurements.map((m) => <li key={m.label}><Icon name="body" /><div className="grow">{m.label}<div className="muted">{signed(m.delta)} {m.unit}</div></div></li>)}
          <li><Icon name="walk" /><div className="grow">Cardio<div className="muted">{r.cardio.count ? `${r.cardio.count} session${r.cardio.count === 1 ? '' : 's'} · ${+r.cardio.km.toFixed(1)} km · ${r.cardio.minutes} min` : 'No cardio recorded'}{monthly && prev ? ` (last month ${prev.cardio.count})` : ''}</div></div></li>
        </ul>
      </Card>
      {r.recommendations.length > 0 && (
        <Card>
          <h3>{monthly ? 'Recommendations' : 'For next week'}</h3>
          <ul className="bullets">{r.recommendations.map((x, i) => <li key={i}>{x}</li>)}</ul>
          <div className="muted small">Advice only, based on what you logged. You decide what to change.</div>
        </Card>
      )}
    </>
  )
}

function Group({ title, items, tone }: { title: string; items: string[]; tone: 'good' | 'warn' | 'muted' }) {
  if (!items.length) return null
  return (
    <div className="group">
      <Badge tone={tone}>{title} · {items.length}</Badge>
      <div className="small">{items.join(', ')}</div>
    </div>
  )
}
