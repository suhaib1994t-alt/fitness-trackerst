import { useState } from 'react'
import type { AllData } from '../lib/hooks'
import { Card, Field, NumField, Sheet, Stat, Empty, Icon } from '../components/ui'
import { db, uid, CARDIO_TYPES, type CardioSession } from '../lib/db'
import { fmtDate, todayISO, weekNumberForDate, weekStartDate, addDays } from '../lib/logic'
import { CARDIO_LINKS, CARDIO_TARGET } from '../lib/seed'

const blank = (): CardioSession => ({ id: uid(), date: todayISO(), activity: CARDIO_TYPES[0], durationMin: 0, notes: '' })

export default function Cardio({ d }: { d: AllData }) {
  const [edit, setEdit] = useState<CardioSession | null>(null)
  const wk = weekNumberForDate(todayISO())
  const totals = (n: number) => {
    const from = weekStartDate(n), to = addDays(from, 6)
    const c = d.cardio.filter((x) => x.date >= from && x.date <= to)
    return { n: c.length, km: c.reduce((a, x) => a + (x.distanceKm ?? 0), 0), min: c.reduce((a, x) => a + x.durationMin, 0) }
  }
  const cur = totals(wk), prev = totals(wk - 1)
  const list = [...d.cardio].reverse()
  return (
    <>
      <Card>
        <div className="eyebrow">This week (Week {wk})</div>
        <div className="stats3">
          <Stat label="Sessions" value={cur.n} sub={`last wk ${prev.n}`} tone="muted" />
          <Stat label="Distance" value={`${+cur.km.toFixed(1)} km`} sub={`last wk ${+prev.km.toFixed(1)}`} tone="muted" />
          <Stat label="Time" value={`${cur.min} min`} sub={`last wk ${prev.min}`} tone="muted" />
        </div>
        <div className="muted small">Target: {CARDIO_TARGET}</div>
        <div className="row gap wrap small">
          {CARDIO_LINKS.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noreferrer" className="link"><Icon name="video" size={14} /> {l.label}</a>)}
        </div>
      </Card>
      <button className="btn primary block" onClick={() => setEdit(blank())}><Icon name="plus" size={18} /> Log cardio</button>
      {!list.length && <Empty>No cardio logged yet.</Empty>}
      {list.length > 0 && (
        <Card>
          <ul className="list">
            {list.map((c) => (
              <li key={c.id} onClick={() => setEdit(c)}>
                <Icon name="walk" />
                <div className="grow">
                  <div>{c.activity}</div>
                  <div className="muted">
                    {fmtDate(c.date, { weekday: 'short', day: 'numeric', month: 'short' })} · {c.durationMin} min
                    {c.distanceKm != null ? ` · ${c.distanceKm} km` : ''}{c.incline != null ? ` · ${c.incline}% incline` : ''}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <CardioSheet value={edit} onClose={() => setEdit(null)} />
    </>
  )
}

function CardioSheet({ value, onClose }: { value: CardioSession | null; onClose: () => void }) {
  const [c, setC] = useState<CardioSession | null>(value)
  const [key, setKey] = useState(value?.id)
  if (value?.id !== key) { setKey(value?.id); setC(value) }
  if (!c) return null
  const set = (p: Partial<CardioSession>) => setC({ ...c, ...p })
  const exists = value && (value.durationMin > 0 || value.distanceKm != null)
  return (
    <Sheet open={!!value} onClose={onClose} title={exists ? 'Edit cardio' : 'Log cardio'}>
      <Field label="Activity">
        <select className="input" value={c.activity} onChange={(e) => set({ activity: e.target.value })}>
          {CARDIO_TYPES.map((t) => <option key={t}>{t}</option>)}
        </select>
      </Field>
      <Field label="Date"><input className="input" type="date" value={c.date} onChange={(e) => set({ date: e.target.value })} /></Field>
      <div className="grid2">
        <Field label="Duration (min)"><NumField className="input" value={c.durationMin || undefined} onChange={(v) => set({ durationMin: v ?? 0 })} inputMode="numeric" /></Field>
        <Field label="Distance (km)"><NumField className="input" value={c.distanceKm} onChange={(v) => set({ distanceKm: v })} /></Field>
        <Field label="Incline (%) optional"><NumField className="input" value={c.incline} onChange={(v) => set({ incline: v })} /></Field>
        <Field label="Speed (km/h) optional"><NumField className="input" value={c.speed} onChange={(v) => set({ speed: v })} /></Field>
        <Field label="Calories optional"><NumField className="input" value={c.calories} onChange={(v) => set({ calories: v })} inputMode="numeric" /></Field>
      </div>
      <Field label="Notes"><textarea className="input" rows={2} value={c.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>
      <button className="btn primary block" disabled={!c.durationMin} onClick={async () => { await db.cardio.put(c); onClose() }}>Save</button>
      {exists && <button className="btn danger-ghost block" onClick={async () => { if (confirm('Delete this cardio session?')) { await db.cardio.delete(c.id); onClose() } }}>Delete</button>}
    </Sheet>
  )
}
