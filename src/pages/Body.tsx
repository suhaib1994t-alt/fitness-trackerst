import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import type { AllData } from '../lib/hooks'
import { Card, Header, Icon, Sheet, Field, NumField, Segmented, signed, Empty } from '../components/ui'
import { LineChart } from '../components/LineChart'
import { db, uid, type BodyEntry, type Photo } from '../lib/db'
import { BODY_FIELDS, bodySeries, changeOver, fmtDate, todayISO, type BodyKey } from '../lib/logic'
import { shrinkImage } from '../lib/backup'

const blank = (): BodyEntry => ({ id: uid(), date: todayISO(), notes: '' })

export default function Body({ d }: { d: AllData }) {
  const [tab, setTab] = useState<'measure' | 'photos'>('measure')
  const [edit, setEdit] = useState<BodyEntry | null>(null)
  const [metric, setMetric] = useState<BodyKey>('weight')
  const series = bodySeries(d.body, metric)
  const field = BODY_FIELDS.find((f) => f.key === metric)!
  return (
    <div className="page">
      <Header title="Body" right={<button className="btn primary sm" onClick={() => setEdit(blank())}><Icon name="plus" size={16} /> Log</button>} />
      <Segmented value={tab} onChange={setTab} options={[{ value: 'measure', label: 'Measurements' }, { value: 'photos', label: 'Photos' }]} />
      {tab === 'measure' ? (
        <>
          <Card>
            <h3>Latest</h3>
            <table className="table">
              <thead><tr><th /><th>Now</th><th>7 days</th><th>30 days</th></tr></thead>
              <tbody>
                {BODY_FIELDS.map((f) => {
                  const s = bodySeries(d.body, f.key)
                  const last = s[s.length - 1]
                  const w = changeOver(s, 7), m = changeOver(s, 30)
                  return (
                    <tr key={f.key} className={metric === f.key ? 'sel' : ''} onClick={() => setMetric(f.key)}>
                      <td>{f.label}</td>
                      <td className="strong">{last ? `${+last.value.toFixed(1)} ${f.unit}` : '—'}</td>
                      <td className="muted">{w ? signed(w.delta) : '—'}</td>
                      <td className="muted">{m ? signed(m.delta) : '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <div className="muted small">Change compared with your latest entry at least 7 / 30 days earlier. Tap a row to chart it.</div>
          </Card>
          <Card>
            <h3>{field.label}</h3>
            <LineChart data={series.map((p) => ({ x: fmtDate(p.date), y: p.value }))} unit={` ${field.unit}`} />
          </Card>
          <Card>
            <h3>History</h3>
            {!d.body.length && <Empty>Log your weight or any measurement. Every field is optional.</Empty>}
            <ul className="list">
              {[...d.body].reverse().map((b) => (
                <li key={b.id} onClick={() => setEdit(b)}>
                  <div className="grow">
                    <div>{fmtDate(b.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</div>
                    <div className="muted">{BODY_FIELDS.filter((f) => b[f.key] != null).map((f) => `${f.label} ${b[f.key]}${f.unit === '%' ? '%' : ' ' + f.unit}`).join(' · ') || 'Notes only'}</div>
                    {b.notes && <div className="muted small">{b.notes}</div>}
                  </div>
                  <Icon name="chevron" size={16} />
                </li>
              ))}
            </ul>
          </Card>
        </>
      ) : <Photos />}
      <BodySheet value={edit} onClose={() => setEdit(null)} />
    </div>
  )
}

function BodySheet({ value, onClose }: { value: BodyEntry | null; onClose: () => void }) {
  const [b, setB] = useState(value)
  const [k, setK] = useState(value?.id)
  if (value?.id !== k) { setK(value?.id); setB(value) }
  const exists = useLiveQuery(async () => (value ? !!(await db.body.get(value.id)) : false), [value?.id])
  if (!b) return null
  const any = BODY_FIELDS.some((f) => b[f.key] != null) || b.notes.trim()
  return (
    <Sheet open={!!value} onClose={onClose} title={exists ? 'Edit entry' : 'Log measurements'}>
      <Field label="Date"><input className="input" type="date" value={b.date} onChange={(e) => setB({ ...b, date: e.target.value })} /></Field>
      <div className="grid2">
        {BODY_FIELDS.map((f) => (
          <Field key={f.key} label={`${f.label} (${f.unit})`}>
            <NumField className="input" value={b[f.key]} onChange={(v) => setB({ ...b, [f.key]: v })} />
          </Field>
        ))}
      </div>
      <Field label="Notes"><textarea className="input" rows={2} value={b.notes} onChange={(e) => setB({ ...b, notes: e.target.value })} /></Field>
      <button className="btn primary block" disabled={!any} onClick={async () => { await db.body.put(b); onClose() }}>Save</button>
      {exists && <button className="btn danger-ghost block" onClick={async () => { if (confirm('Delete this entry?')) { await db.body.delete(b.id); onClose() } }}>Delete</button>}
    </Sheet>
  )
}

function useObjectUrl(blob?: Blob) {
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : undefined), [blob])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  return url
}
function Thumb({ p, onClick, selected }: { p: Photo; onClick?: () => void; selected?: boolean }) {
  const url = useObjectUrl(p.blob)
  return (
    <button className={`thumb ${selected ? 'sel' : ''}`} onClick={onClick}>
      <img src={url} alt={`Progress photo ${p.date}`} />
      <span>{fmtDate(p.date)}</span>
    </button>
  )
}
function Big({ p }: { p?: Photo }) {
  const url = useObjectUrl(p?.blob)
  if (!p) return <div className="big empty-photo">Pick a photo</div>
  return <figure className="big"><img src={url} alt={`Progress photo ${p.date}`} /><figcaption>{fmtDate(p.date, { day: 'numeric', month: 'short', year: 'numeric' })}{p.note ? ` · ${p.note}` : ''}</figcaption></figure>
}

function Photos() {
  const photos = useLiveQuery(() => db.photos.orderBy('date').toArray()) ?? []
  const [date, setDate] = useState(todayISO())
  const [busy, setBusy] = useState(false)
  const [sel, setSel] = useState<string[]>([])
  const pick = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s.slice(-1), id]))
  const a = photos.find((p) => p.id === sel[0]), b = photos.find((p) => p.id === sel[1])
  const [first, second] = a && b && a.date > b.date ? [b, a] : [a, b]
  return (
    <>
      <Card>
        <h3>Add progress photo</h3>
        <div className="row gap">
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <label className="btn primary sm">
            <Icon name="camera" size={16} /> {busy ? 'Saving…' : 'Choose'}
            <input type="file" accept="image/*" hidden onChange={async (e) => {
              const f = e.target.files?.[0]; if (!f) return
              setBusy(true)
              try { await db.photos.add({ id: uid(), date, blob: await shrinkImage(f), note: '' }) } finally { setBusy(false); e.target.value = '' }
            }} />
          </label>
        </div>
        <div className="muted small">Photos stay on this phone only.</div>
      </Card>
      {photos.length === 0 ? <Empty>No photos yet.</Empty> : (
        <>
          <Card>
            <h3>Compare</h3>
            <div className="muted small">Tap two photos below to compare them side by side.</div>
            <div className="compare"><Big p={first} /><Big p={second} /></div>
            {first && second && <div className="muted small center-text">{Math.round((new Date(second.date).getTime() - new Date(first.date).getTime()) / 86400000)} days apart</div>}
          </Card>
          <div className="thumbs">{[...photos].reverse().map((p) => <Thumb key={p.id} p={p} selected={sel.includes(p.id)} onClick={() => pick(p.id)} />)}</div>
          {sel.length > 0 && <button className="btn danger-ghost block" onClick={async () => { if (confirm(`Delete ${sel.length} selected photo${sel.length > 1 ? 's' : ''}?`)) { await db.photos.bulkDelete(sel); setSel([]) } }}><Icon name="trash" size={16} /> Delete selected</button>}
        </>
      )}
    </>
  )
}
