import { useMemo, useRef, useState } from 'react'

export interface Pt { x: string; y: number; label?: string }

/** Single-series line chart: 2px line, 8px markers, recessive grid, tap/hover crosshair with tooltip. */
export function LineChart({ data, unit = '', height = 180, format = (v: number) => String(+v.toFixed(1)) }: {
  data: Pt[]
  unit?: string
  height?: number
  format?: (v: number) => string
}) {
  const ref = useRef<SVGSVGElement>(null)
  const [hover, setHover] = useState<number | null>(null)
  const W = 340, H = height, padL = 36, padR = 12, padT = 14, padB = 26
  const { min, max, ticks } = useMemo(() => {
    if (!data.length) return { min: 0, max: 1, ticks: [0, 1] }
    let lo = Math.min(...data.map((d) => d.y)), hi = Math.max(...data.map((d) => d.y))
    if (lo === hi) { lo -= 1; hi += 1 }
    const pad = (hi - lo) * 0.12
    lo -= pad; hi += pad
    const step = niceStep((hi - lo) / 3)
    lo = Math.floor(lo / step) * step
    hi = Math.ceil(hi / step) * step
    const t: number[] = []
    for (let v = lo; v <= hi + 1e-9; v += step) t.push(+v.toFixed(4))
    return { min: lo, max: hi, ticks: t }
  }, [data])
  if (!data.length) return <div className="chart-empty">No data yet</div>
  const xs = (i: number) => padL + (data.length === 1 ? (W - padL - padR) / 2 : (i * (W - padL - padR)) / (data.length - 1))
  const ys = (v: number) => padT + (1 - (v - min) / (max - min)) * (H - padT - padB)
  const d = data.map((p, i) => `${i ? 'L' : 'M'}${xs(i).toFixed(1)},${ys(p.y).toFixed(1)}`).join(' ')
  const labelEvery = Math.ceil(data.length / 5)

  const pick = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect()
    const x = ((clientX - r.left) / r.width) * W
    let best = 0, bd = Infinity
    data.forEach((_, i) => { const dd = Math.abs(xs(i) - x); if (dd < bd) { bd = dd; best = i } })
    setHover(best)
  }
  const h = hover != null ? data[hover] : null
  const tipLeft = hover != null ? Math.min(Math.max((xs(hover) / W) * 100, 18), 82) : 0

  return (
    <div className="chart">
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Chart with ${data.length} points, latest ${format(data[data.length - 1].y)}${unit}`}
        onPointerMove={(e) => pick(e.clientX)}
        onPointerDown={(e) => pick(e.clientX)}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W - padR} y1={ys(t)} y2={ys(t)} className="grid" />
            <text x={padL - 6} y={ys(t) + 4} textAnchor="end" className="axis">{format(t)}</text>
          </g>
        ))}
        {data.map((p, i) => (i % labelEvery === 0 || i === data.length - 1) && (
          <text key={i} x={xs(i)} y={H - 6} textAnchor="middle" className="axis">{p.x}</text>
        ))}
        <path d={d} className="line" />
        {hover != null && <line x1={xs(hover)} x2={xs(hover)} y1={padT} y2={H - padB} className="crosshair" />}
        {data.map((p, i) => (
          <circle key={i} cx={xs(i)} cy={ys(p.y)} r={hover === i ? 5.5 : 4} className="dot" />
        ))}
      </svg>
      {h && (
        <div className="tip" style={{ left: `${tipLeft}%` }}>
          <strong>{format(h.y)}{unit}</strong>
          <span>{h.label ?? h.x}</span>
        </div>
      )}
    </div>
  )
}

function niceStep(raw: number) {
  const p = Math.pow(10, Math.floor(Math.log10(raw || 1)))
  const n = raw / p
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p
}
