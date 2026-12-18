import type { AllData } from '../lib/hooks'
import { Card, Header, Icon, Stat, signed, Badge } from '../components/ui'
import { go } from '../lib/router'
import {
  bodySeries, completedSorted, fmtDate, fmtKg, nextDay, personalRecords, sessionCompletion, streakWeeks,
  summarizeSets, todayISO, weekNumberForDate, weekStartDate,
} from '../lib/logic'
import { startWorkout, duplicateWeek } from '../lib/actions'
import { CARDIO_TARGET } from '../lib/seed'

export default function Home({ d }: { d: AllData }) {
  const today = todayISO()
  const calWeek = weekNumberForDate(today)
  const hour = new Date().getHours()
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const completed = completedSorted(d.sessions)
  const open = d.sessions.find((s) => s.status === 'active' || s.status === 'paused')

  // active training week = earliest week that still has an unfinished day, else latest
  const weeks = d.weeks
  const activeWeek = weeks.find((w) => nextDay(d.dayPlans, d.sessions, w)) ?? weeks[weeks.length - 1]
  const days = activeWeek ? d.dayPlans.filter((x) => x.weekId === activeWeek.id).sort((a, b) => a.order - b.order) : []
  const doneInWeek = activeWeek ? new Set(completed.filter((s) => s.weekId === activeWeek.id).map((s) => s.dayPlanId)) : new Set<string>()
  const doneCount = days.filter((x) => doneInWeek.has(x.id)).length
  const next = nextDay(d.dayPlans, d.sessions, activeWeek)
  const nextPlans = next ? d.exercisePlans.filter((p) => p.dayPlanId === next.id) : []

  // consistency: last 4 calendar weeks, sessions done vs 3 per week
  const fourAgo = weekStartDate(calWeek - 3)
  const recent = completed.filter((s) => s.date >= fourAgo).length
  const weeksCounted = Math.min(4, Math.max(1, calWeek - 46))
  const consistency = Math.round((recent / (weeksCounted * 3)) * 100)

  const ws = bodySeries(d.body, 'weight')
  const lastW = ws[ws.length - 1], prevW = ws[ws.length - 2]
  const prs = personalRecords(d.sessions)
  const lastPR = prs[prs.length - 1]
  const lastSession = completed[completed.length - 1]
  const lastBody = d.body[d.body.length - 1]
  const lastCardio = d.cardio[d.cardio.length - 1]
  const pending = d.recommendations.filter((r) => r.status === 'pending').length

  return (
    <div className="page">
      <Header
        sub={new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
        title={greet}
        right={<button className="icon-btn" aria-label="Settings and backup" onClick={() => go('settings')}><Icon name="gear" /></button>}
      />

      <div className="row gap">
        <Badge tone="accent">Week {activeWeek?.number ?? calWeek}</Badge>
        <Badge tone={consistency >= 80 ? 'good' : consistency >= 50 ? 'warn' : 'muted'}>{consistency}% consistency · 4 wks</Badge>
      </div>

      {open && (
        <Card className="accent-card" onClick={() => go(`session/${open.id}`)}>
          <div className="row between">
            <div>
              <div className="eyebrow light">{open.status === 'paused' ? 'Paused workout' : 'Workout in progress'}</div>
              <h2>{open.dayName}</h2>
              <div className="muted light">{Math.round(sessionCompletion(open) * 100)}% of sets done</div>
            </div>
            <span className="btn white">Resume</span>
          </div>
        </Card>
      )}

      <Card>
        <div className="row between">
          <h3>This week</h3>
          <span className="muted">{activeWeek ? `from ${fmtDate(activeWeek.startDate)}` : ''}</span>
        </div>
        <div className="progress-bar"><div style={{ width: `${days.length ? (doneCount / days.length) * 100 : 0}%` }} /></div>
        <div className="stats3">
          <Stat label="Completed" value={doneCount} />
          <Stat label="Remaining" value={days.length - doneCount} />
          <Stat label="Done" value={`${days.length ? Math.round((doneCount / days.length) * 100) : 0}%`} />
        </div>
        <div className="day-pills">
          {days.map((x) => (
            <span key={x.id} className={`day-pill ${doneInWeek.has(x.id) ? 'done' : next?.id === x.id ? 'next' : ''}`}>
              {doneInWeek.has(x.id) && <Icon name="check" size={14} />} {x.name}
            </span>
          ))}
        </div>
      </Card>

      {!open && next && (
        <Card>
          <div className="eyebrow">Next workout · Day {next.order}</div>
          <h2>{next.name}</h2>
          <div className="muted">{next.focus} · {nextPlans.length} exercises</div>
          <button className="btn primary block" onClick={async () => go(`session/${await startWorkout(next.id)}`)}>
            <Icon name="play" size={18} /> Start workout
          </button>
          <button className="btn ghost block" onClick={() => go(`week/${activeWeek!.id}`)}>Preview plan</button>
        </Card>
      )}
      {!open && !next && activeWeek && (
        <Card>
          <div className="eyebrow">Week {activeWeek.number} complete</div>
          <h2>Ready for Week {activeWeek.number + 1}?</h2>
          <p className="muted">Copy this week's program to start the next one. Week {activeWeek.number} stays saved as it is.</p>
          <button className="btn primary block" onClick={async () => go(`week/${await duplicateWeek(activeWeek.id)}`)}>
            <Icon name="copy" size={18} /> Start Week {activeWeek.number + 1}
          </button>
        </Card>
      )}

      <div className="grid2">
        <Card onClick={() => go('body')}>
          <Stat label="Body weight" value={lastW ? fmtKg(lastW.value) : '—'} sub={lastW && prevW ? `${signed(lastW.value - prevW.value)} kg vs previous` : 'Tap to log'} tone="muted" />
        </Card>
        <Card onClick={() => go('workouts/history')}>
          <Stat label="Workouts" value={completed.length} sub="completed in total" tone="muted" />
        </Card>
        <Card>
          <Stat label="Streak" value={`${streakWeeks(d.sessions)} wk`} sub="weeks in a row trained" tone="muted" />
        </Card>
        <Card onClick={() => go('insights')}>
          <Stat label="Suggestions" value={pending} sub={pending ? 'waiting for your review' : 'nothing pending'} tone={pending ? 'good' : 'muted'} />
        </Card>
      </div>

      <Card>
        <h3>Recent activity</h3>
        <ul className="list">
          <li onClick={() => lastSession && go(`session/${lastSession.id}`)}>
            <Icon name="dumbbell" />
            <div className="grow">
              <div>Last workout</div>
              <div className="muted">{lastSession ? `${lastSession.dayName} · ${fmtDate(lastSession.date)}` : 'None yet'}</div>
            </div>
          </li>
          <li onClick={() => lastPR && go(`exercise/${lastPR.exerciseId}`)}>
            <Icon name="trophy" />
            <div className="grow">
              <div>Latest personal record</div>
              <div className="muted">{lastPR ? `${lastPR.name}: ${fmtKg(lastPR.weight)} × ${lastPR.reps} · ${fmtDate(lastPR.date)}` : 'Records appear after your second session of an exercise'}</div>
            </div>
          </li>
          <li onClick={() => go('body')}>
            <Icon name="body" />
            <div className="grow">
              <div>Body update</div>
              <div className="muted">{lastBody ? `${fmtDate(lastBody.date)}${lastBody.weight != null ? ` · ${fmtKg(lastBody.weight)}` : ''}` : 'No measurements yet'}</div>
            </div>
          </li>
          <li onClick={() => go('workouts/cardio')}>
            <Icon name="walk" />
            <div className="grow">
              <div>Cardio</div>
              <div className="muted">{lastCardio ? `${lastCardio.activity} · ${lastCardio.distanceKm != null ? `${lastCardio.distanceKm} km · ` : ''}${lastCardio.durationMin} min · ${fmtDate(lastCardio.date)}` : `Target: ${CARDIO_TARGET}`}</div>
            </div>
          </li>
        </ul>
        {lastSession && <div className="muted small">Last: {lastSession.exercises.slice(0, 2).map((e) => `${e.name} ${summarizeSets(e.sets)}`).join(' · ')}</div>}
      </Card>
    </div>
  )
}
