import { useEffect, useState } from 'react'
import { useRoute, go } from './lib/router'
import { useAll } from './lib/hooks'
import { seedIfEmpty } from './lib/seed'
import { Icon } from './components/ui'
import Home from './pages/Home'
import Workouts from './pages/Workouts'
import WeekPage from './pages/WeekPage'
import SessionPage from './pages/SessionPage'
import ExercisePage from './pages/ExercisePage'
import Progress from './pages/Progress'
import Body from './pages/Body'
import Insights from './pages/Insights'
import Settings from './pages/Settings'

const NAV = [
  { key: 'home', label: 'Home', icon: 'home' },
  { key: 'workouts', label: 'Workouts', icon: 'dumbbell' },
  { key: 'progress', label: 'Progress', icon: 'chart' },
  { key: 'body', label: 'Body', icon: 'body' },
  { key: 'insights', label: 'Insights', icon: 'spark' },
]
const SECTION: Record<string, string> = { week: 'workouts', session: 'workouts', exercise: 'progress', settings: 'home' }

export default function App() {
  const [ready, setReady] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => {
    seedIfEmpty().then(() => setReady(true)).catch((e) => setErr(String(e)))
    navigator.storage?.persist?.().catch(() => {})
  }, [])
  const route = useRoute()
  const d = useAll()
  if (err) return <div className="page"><p>Could not open local storage: {err}</p></div>
  if (!ready || !d) return <div className="splash">Loading…</div>
  const [r0, r1] = route
  const section = SECTION[r0] ?? r0
  let page
  switch (r0) {
    case 'workouts': page = <Workouts d={d} tab={r1 ?? 'plan'} />; break
    case 'week': page = <WeekPage d={d} id={r1} />; break
    case 'session': page = <SessionPage d={d} id={r1} key={r1} />; break
    case 'exercise': page = <ExercisePage d={d} id={r1} key={r1} />; break
    case 'progress': page = <Progress d={d} />; break
    case 'body': page = <Body d={d} />; break
    case 'insights': page = <Insights d={d} />; break
    case 'settings': page = <Settings />; break
    default: page = <Home d={d} />
  }
  const hideNav = r0 === 'session' && d.sessions.find((s) => s.id === r1 && (s.status === 'active' || s.status === 'paused'))
  return (
    <>
      <main className={hideNav ? 'no-nav' : ''}>{page}</main>
      {!hideNav && (
        <nav className="bottom-nav">
          {NAV.map((n) => (
            <button key={n.key} className={section === n.key ? 'on' : ''} onClick={() => go(n.key)} aria-current={section === n.key ? 'page' : undefined}>
              <Icon name={n.icon} size={22} />
              <span>{n.label}</span>
            </button>
          ))}
        </nav>
      )}
    </>
  )
}
