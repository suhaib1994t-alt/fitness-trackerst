import { useEffect, useMemo, useRef, useState } from 'react'
import { db, uid, type WorkoutSession, type SessionExercise, type SetRecord } from '../lib/db'
import type { AllData } from '../lib/hooks'
import { Card, Header, Icon, NumField, Badge, Stat } from '../components/ui'
import { go } from '../lib/router'
import {
  completedSorted, evaluateProgression, exerciseHistory, fmtDate, fmtDuration, fmtKg, personalRecords, sessionCompletion,
  sessionCounts, sessionElapsed, sessionVolume, STATUS_LABEL, summarizeSets,
} from '../lib/logic'
import { cancelSession, finishSession, pauseSession, resumeSession, saveSession } from '../lib/actions'
import { RecommendationCard } from './Insights'

export default function SessionPage({ d, id }: { d: AllData; id: string }) {
  const [s, setS] = useState<WorkoutSession | null | undefined>(undefined)
  useEffect(() => { db.sessions.get(id).then((x) => setS(x ?? null)) }, [id])
  // keep status/timer fields in sync with DB changes made by actions (pause/finish)
  const dbS = d.sessions.find((x) => x.id === id)
  useEffect(() => {
    if (dbS && s && (dbS.status !== s.status || dbS.runningSince !== s.runningSince)) setS((cur) => cur && { ...cur, status: dbS.status, runningSince: dbS.runningSince, elapsedMs: dbS.elapsedMs, finishedAt: dbS.finishedAt })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dbS?.status, dbS?.runningSince])

  if (s === undefined) return <div className="page" />
  if (s === null) return <div className="page"><Header title="Workout not found" backTo="home" /></div>
  return <SessionView d={d} s={s} setS={setS} />
}

function SessionView({ d, s, setS }: { d: AllData; s: WorkoutSession; setS: (s: WorkoutSession) => void }) {
  const update = (next: WorkoutSession) => { setS(next); saveSession(next) }
  const updEx = (exId: string, patch: (e: SessionExercise) => SessionExercise) =>
    update({ ...s, exercises: s.exercises.map((e) => (e.id === exId ? patch(e) : e)) })

  const live = s.status === 'active' || s.status === 'paused'
  const [now, setNow] = useState(Date.now())
  useEffect(() => { if (s.status !== 'active') return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [s.status])
  const rest = useRest()

  const others = useMemo(() => d.sessions.filter((x) => x.id !== s.id && x.startedAt < s.startedAt), [d.sessions, s.id, s.startedAt])
  const pct = Math.round(sessionCompletion(s) * 100)
  const week = d.weeks.find((w) => w.id === s.weekId)

  const toggleDone = (e: SessionExercise, set: SetRecord) => {
    const done = !set.done
    let reps = set.reps
    if (done && reps == null) {
      const prev = lastPerf(others, e.exerciseId)
      const idx = e.sets.indexOf(set)
      reps = prev?.sets[idx]?.reps ?? e.repMax
    }
    updEx(e.id, (x) => ({ ...x, sets: x.sets.map((y) => (y.id === set.id ? { ...y, done, reps } : y)) }))
    if (done && live) rest.start()
  }

  return (
    <div className="page session">
      <Header
        backTo="home"
        sub={`Week ${week?.number ?? ''} · ${fmtDate(s.date, { weekday: 'short', day: 'numeric', month: 'short' })}`}
        title={s.dayName}
        right={live ? <div className="timer-pill"><Icon name="timer" size={16} /> {fmtDuration(sessionElapsed(s, now))}</div> : <Badge tone="good">Completed</Badge>}
      />
      {live && (
        <>
          <div className="progress-bar"><div style={{ width: `${pct}%` }} /></div>
          <div className="muted small">{pct}% of sets done · {s.focus}</div>
        </>
      )}
      {s.status === 'paused' && (
        <Card className="warn-card">
          <div className="row between"><span>Workout paused. Your progress is saved.</span>
            <button className="btn primary sm" onClick={() => resumeSession(s)}>Resume</button></div>
        </Card>
      )}
      {s.status === 'completed' && <Summary d={d} s={s} />}

      {s.exercises.map((e) => (
        <ExerciseCard key={e.id} e={e} others={others} live={live}
          onChange={(patch) => updEx(e.id, patch)} onToggle={(set) => toggleDone(e, set)} />
      ))}

      <Card>
        <label className="field"><span>Workout notes</span>
          <textarea className="input" rows={2} value={s.notes} onChange={(ev) => update({ ...s, notes: ev.target.value })} placeholder="How did it feel?" />
        </label>
      </Card>

      {live ? (
        <div className="session-actions">
          <button className="btn primary block lg" onClick={async () => {
            const pending = s.exercises.reduce((a, e) => a + e.sets.filter((x) => !x.done).length, 0)
            if (pending && !confirm(`${pending} set${pending === 1 ? ' is' : 's are'} not marked done and won't count. Finish anyway?`)) return
            await finishSession(s); rest.stop()
            const fresh = await db.sessions.get(s.id); if (fresh) setS(fresh)
            window.scrollTo(0, 0)
          }}><Icon name="check" size={18} /> Finish workout</button>
          <div className="row gap">
            {s.status === 'active'
              ? <button className="btn ghost grow" onClick={() => { pauseSession(s); rest.stop(); go('home') }}><Icon name="pause" size={16} /> Pause</button>
              : <button className="btn ghost grow" onClick={() => resumeSession(s)}><Icon name="play" size={16} /> Resume</button>}
            <button className="btn danger-ghost grow" onClick={async () => { if (confirm('Cancel this workout? Logged sets will be discarded.')) { await cancelSession(s); rest.stop(); go('home') } }}>Cancel</button>
          </div>
        </div>
      ) : (
        <button className="btn danger-ghost block" onClick={async () => {
          if (!confirm('Delete this workout from your history? This cannot be undone.')) return
          await db.sessions.delete(s.id); await db.recommendations.where('sessionId').equals(s.id).delete(); go('workouts/history')
        }}><Icon name="trash" size={16} /> Delete workout</button>
      )}
      {live && <RestBar rest={rest} />}
    </div>
  )
}

function lastPerf(others: WorkoutSession[], exerciseId: string) {
  const h = exerciseHistory(others, exerciseId)
  return h[h.length - 1]?.ex
}

function ExerciseCard({ e, others, live, onChange, onToggle }: {
  e: SessionExercise; others: WorkoutSession[]; live: boolean
  onChange: (p: (e: SessionExercise) => SessionExercise) => void
  onToggle: (s: SetRecord) => void
}) {
  const hist = useMemo(() => exerciseHistory(others, e.exerciseId), [others, e.exerciseId])
  const prev = hist[hist.length - 1]
  const status = evaluateProgression(hist, e.sets.filter((x) => !x.warmup).length)
  const warm = e.sets.filter((x) => x.warmup).length
  const work = e.sets.length - warm
  const reps = e.repMin === e.repMax ? `${e.repMax}` : `${e.repMin}–${e.repMax}`
  const done = e.sets.filter((x) => x.done).length
  const setSet = (id: string, p: Partial<SetRecord>) => onChange((x) => ({ ...x, sets: x.sets.map((y) => (y.id === id ? { ...y, ...p } : y)) }))
  const [notes, showNotes] = useState(!!e.notes)
  return (
    <Card className={`ex-card ${done === e.sets.length && e.sets.length ? 'complete' : ''}`}>
      <div className="row between top">
        <div className="grow">
          <h3 className="tappable-text" onClick={() => go(`exercise/${e.exerciseId}`)}>{e.name}</h3>
          <div className="muted">Target: {warm ? `${warm} warm-up + ` : ''}{work} working × {reps} reps{e.repNote ? ` ${e.repNote}` : ''}</div>
        </div>
        {e.videoUrl && <a className="icon-btn" href={e.videoUrl} target="_blank" rel="noreferrer" aria-label="Watch demonstration"><Icon name="video" /></a>}
      </div>
      <div className="prev">
        <span className="muted">Previous:</span> {prev ? <>{summarizeSets(prev.ex.sets)} <span className="muted">· {fmtDate(prev.session.date)}</span></> : <span className="muted">first time</span>}
      </div>
      {live && status.status === 'ready' && <div className="hint good">Last time you hit every target. Ready to progress if it felt controlled.</div>}
      {live && status.status === 'decreased' && <div className="hint warn">{STATUS_LABEL.decreased} last time. Focus on form.</div>}

      <div className="sets">
        <div className="set-row head"><span>Set</span><span>kg</span><span>Reps</span><span /></div>
        {e.sets.map((x, i) => {
          const pv = prev?.ex.sets[i]
          return (
            <div key={x.id} className={`set-row ${x.done ? 'done' : ''} ${x.warmup ? 'warm' : ''}`}>
              <button className="set-label" onClick={() => setSet(x.id, { warmup: !x.warmup })} aria-label={x.warmup ? 'Warm-up set, tap to make working' : 'Working set, tap to make warm-up'}>
                {x.warmup ? 'W' : i + 1 - e.sets.slice(0, i).filter((y) => y.warmup).length}
              </button>
              <NumField className="cell" value={x.weight} placeholder="BW" label={`Set ${i + 1} weight in kg`} onChange={(v) => setSet(x.id, { weight: v ?? null })} />
              <NumField className="cell" value={x.reps} inputMode="numeric" placeholder={pv?.reps != null ? String(pv.reps) : String(e.repMax)} label={`Set ${i + 1} reps`} onChange={(v) => setSet(x.id, { reps: v ?? null })} />
              <button className={`check ${x.done ? 'on' : ''}`} onClick={() => onToggle(x)} aria-label={x.done ? 'Mark set not done' : 'Mark set done'} aria-pressed={x.done}>
                <Icon name="check" size={20} stroke={2.5} />
              </button>
            </div>
          )
        })}
      </div>
      <div className="row gap">
        <button className="btn ghost sm" onClick={() => onChange((x) => {
          const last = x.sets[x.sets.length - 1]
          return { ...x, sets: [...x.sets, { id: uid(), weight: last?.weight ?? null, reps: null, warmup: false, done: false }] }
        })}><Icon name="plus" size={14} /> Set</button>
        <button className="btn ghost sm" disabled={!e.sets.length} onClick={() => onChange((x) => ({ ...x, sets: x.sets.slice(0, -1) }))}><Icon name="minus" size={14} /> Set</button>
        <button className="btn ghost sm" onClick={() => showNotes(!notes)}>Note</button>
      </div>
      {notes && <textarea className="input" rows={2} value={e.notes} placeholder="Exercise note" onChange={(ev) => onChange((x) => ({ ...x, notes: ev.target.value }))} />}
    </Card>
  )
}

function Summary({ d, s }: { d: AllData; s: WorkoutSession }) {
  const c = sessionCounts(s)
  const prs = personalRecords(d.sessions).filter((p) => p.sessionId === s.id)
  const recs = d.recommendations.filter((r) => r.sessionId === s.id)
  const prevSame = completedSorted(d.sessions).filter((x) => x.dayPlanId !== s.dayPlanId && x.dayName === s.dayName && x.startedAt < s.startedAt).pop()
  const vol = sessionVolume(s)
  return (
    <>
      <Card>
        <h3>Workout summary</h3>
        <div className="stats3">
          <Stat label="Duration" value={fmtDuration(s.elapsedMs)} />
          <Stat label="Volume" value={`${Math.round(vol).toLocaleString()}`} sub={prevSame ? `${vol >= sessionVolume(prevSame) ? '+' : ''}${Math.round(vol - sessionVolume(prevSame)).toLocaleString()} kg vs last ${s.dayName}` : 'kg'} tone="muted" />
          <Stat label="Sets / reps" value={`${c.sets} / ${c.reps}`} />
        </div>
        {prs.length > 0 && (
          <ul className="list compact">
            {prs.map((p) => <li key={p.exerciseId}><Icon name="trophy" /> <div className="grow">New PR: {p.name} {fmtKg(p.weight)} × {p.reps}</div></li>)}
          </ul>
        )}
        <div className="muted small">You can still correct any set below. Changes save automatically.</div>
      </Card>
      {recs.map((r) => <RecommendationCard key={r.id} r={r} d={d} />)}
    </>
  )
}

/* ---------- rest timer ---------- */

function useRest() {
  const [dur, setDur] = useState(() => Number(localStorage.getItem('restDur')) || 90)
  const [endsAt, setEndsAt] = useState<number | null>(() => Number(localStorage.getItem('restEnds')) || null)
  const [, tick] = useState(0)
  const fired = useRef(false)
  useEffect(() => {
    if (!endsAt) return
    const t = setInterval(() => {
      tick((x) => x + 1)
      if (Date.now() >= endsAt && !fired.current) { fired.current = true; navigator.vibrate?.([200, 100, 200]); beep() }
    }, 250)
    return () => clearInterval(t)
  }, [endsAt])
  const start = () => { const e = Date.now() + dur * 1000; fired.current = false; setEndsAt(e); localStorage.setItem('restEnds', String(e)) }
  const stop = () => { setEndsAt(null); localStorage.removeItem('restEnds') }
  const adjust = (sec: number) => {
    const nd = Math.max(15, dur + sec); setDur(nd); localStorage.setItem('restDur', String(nd))
    if (endsAt) { const e = endsAt + sec * 1000; setEndsAt(e); localStorage.setItem('restEnds', String(e)) }
  }
  const left = endsAt ? Math.ceil((endsAt - Date.now()) / 1000) : null
  return { dur, left, start, stop, adjust }
}
function beep() {
  try {
    const ctx = new AudioContext(); const o = ctx.createOscillator(); const g = ctx.createGain()
    o.frequency.value = 880; g.gain.value = 0.15; o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.35)
  } catch { /* audio not available */ }
}

function RestBar({ rest }: { rest: ReturnType<typeof useRest> }) {
  const over = rest.left != null && rest.left <= 0
  return (
    <div className={`rest-bar ${rest.left != null ? 'on' : ''} ${over ? 'over' : ''}`}>
      <Icon name="timer" size={18} />
      <div className="grow">
        {rest.left == null ? <span>Rest {rest.dur}s</span> : over ? <strong>Rest over. Next set!</strong> : <strong>Rest {fmtDuration(rest.left * 1000)}</strong>}
      </div>
      <button className="icon-btn sm" onClick={() => rest.adjust(-15)} aria-label="Less rest">−15</button>
      <button className="icon-btn sm" onClick={() => rest.adjust(15)} aria-label="More rest">+15</button>
      {rest.left == null ? <button className="btn white sm" onClick={rest.start}>Start</button> : <button className="btn white sm" onClick={rest.stop}>{over ? 'Done' : 'Skip'}</button>}
    </div>
  )
}
