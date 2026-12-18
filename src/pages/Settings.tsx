import { useEffect, useState } from 'react'
import { Card, Header, Icon } from '../components/ui'
import { deleteAllData, exportBodyCSV, exportCardioCSV, exportJSON, exportWorkoutsCSV, restoreJSON } from '../lib/backup'
import { getMeta } from '../lib/db'

export default function Settings() {
  const [last, setLast] = useState<number | undefined>()
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [usage, setUsage] = useState<string>('')
  const [msg, setMsg] = useState('')
  const refresh = () => getMeta<number>('lastBackup').then(setLast)
  useEffect(() => {
    refresh()
    navigator.storage?.persisted?.().then(setPersisted)
    navigator.storage?.estimate?.().then((e) => setUsage(e.usage != null ? `${(e.usage / 1048576).toFixed(1)} MB used` : ''))
  }, [])
  const run = async (f: () => Promise<void>, ok: string) => { try { await f(); setMsg(ok); refresh() } catch (e) { setMsg((e as Error).message) } }
  return (
    <div className="page">
      <Header title="Data and backup" backTo="home" />
      <Card>
        <h3>Your data</h3>
        <p className="small">Everything is stored privately on this phone and works offline. Nothing is sent to a server.</p>
        <ul className="list compact">
          <li><div className="grow">Last full backup<div className="muted">{last ? new Date(last).toLocaleString() : 'Never'}</div></div></li>
          <li><div className="grow">Protected from automatic clean-up<div className="muted">{persisted == null ? 'Unknown' : persisted ? 'Yes' : 'Not yet'}{usage ? ` · ${usage}` : ''}</div></div>
            {persisted === false && <button className="btn ghost sm" onClick={async () => setPersisted(!!(await navigator.storage.persist()))}>Protect</button>}</li>
        </ul>
        <p className="muted small">Tip: add this app to your home screen, and download a full backup every week or two. Clearing browser data or deleting the app removes your history.</p>
      </Card>
      <Card>
        <h3>Backup and restore</h3>
        <button className="btn primary block" onClick={() => run(() => exportJSON(true), 'Backup downloaded.')}><Icon name="down" size={16} /> Download full backup (JSON)</button>
        <button className="btn ghost block" onClick={() => run(() => exportJSON(false), 'Backup downloaded (no photos).')}>Backup without photos (smaller)</button>
        <label className="btn ghost block">
          <Icon name="up" size={16} /> Restore from backup
          <input type="file" accept="application/json,.json" hidden onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = ''
            if (!f) return
            if (!confirm('Restoring replaces all data on this phone with the backup. Continue?')) return
            await run(() => restoreJSON(f), 'Restored. All data now matches the backup.')
          }} />
        </label>
      </Card>
      <Card>
        <h3>Export to spreadsheet (CSV)</h3>
        <button className="btn ghost block" onClick={() => run(exportWorkoutsCSV, 'Workout history exported.')}>Workout history</button>
        <button className="btn ghost block" onClick={() => run(exportBodyCSV, 'Body measurements exported.')}>Body measurements</button>
        <button className="btn ghost block" onClick={() => run(exportCardioCSV, 'Cardio exported.')}>Cardio sessions</button>
      </Card>
      {msg && <div className="toast" onClick={() => setMsg('')}>{msg}</div>}
      <Card>
        <h3>Delete all data</h3>
        <p className="muted small">Removes every workout, measurement and photo from this phone. Download a backup first.</p>
        <button className="btn danger-ghost block" onClick={() => { if (confirm('Delete ALL data on this phone? This cannot be undone.') && confirm('Are you sure? Everything will be erased.')) deleteAllData() }}><Icon name="trash" size={16} /> Delete everything</button>
      </Card>
      <p className="muted small center-text">Units: kg and km · Weeks numbered from Week 47 (11 Dec 2026)</p>
    </div>
  )
}
