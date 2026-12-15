const colors = ["#f2a6c9", "#b68bd5", "#78b8da", "#e7a66e", "#8bc8a5"];

export function AlbumChart({ entries = [] }) {
  const total = entries.reduce((n, item) => n + Number(item.plays), 0);
  let offset = 0;
  const stops = entries.map((item, index) => {
    const start = offset;
    offset += total ? Number(item.plays) / total * 100 : 0;
    return `${colors[index % colors.length]} ${start}% ${offset}%`;
  });
  return <div className="panel chart-panel"><h2>Top albums</h2><p className="inline-help">Share of plays among the top albums</p>
    {total ? <div className="donut-layout"><div className="chart-donut" role="img" aria-label={entries.map(e => `${e.name}: ${e.plays} plays`).join(", ")}
      style={{ background: `conic-gradient(${stops.join(",")})` }}><span><b>{total}</b><small>plays</small></span></div>
      <div className="chart-legend">{entries.map((item,i) => <div key={item.name}><i style={{background: colors[i % colors.length]}} /><span>{item.name}</span><b>{item.plays}</b></div>)}</div>
    </div> : <p>No album plays yet.</p>}</div>;
}

export function ListenerChart({ entries = [] }) {
  const max = Math.max(1, ...entries.map(e => Number(e.plays)));
  return <div className="panel chart-panel"><h2>Top listeners</h2><p className="inline-help">Recorded play starts</p>
    {entries.length ? <div className="chart-bars">{entries.map((entry,i) => <div key={i}>
      <div><span>{entry.name}</span><b>{entry.plays}</b></div>
      <div className="chart-bar-track"><i style={{width: `${Number(entry.plays)/max*100}%`, background: colors[i % colors.length]}} /></div>
    </div>)}</div> : <p>No listener activity yet.</p>}</div>;
}

export function DailyChart({ entries = [] }) {
  const max = Math.max(1, ...entries.map(e => Number(e.plays)));
  const points = entries.map((entry,i) => ({
    x: entries.length === 1 ? 330 : 48 + i * 560 / (entries.length - 1),
    y: 175 - Number(entry.plays) / max * 145, ...entry
  }));
  const line = points.map(p => `${p.x},${p.y}`).join(" ");
  return <div className="panel chart-panel daily-chart"><h2>Daily plays</h2><p className="inline-help">Last 7 days · UTC</p>
    {points.length ? <><svg viewBox="0 0 640 220" role="img" aria-label={entries.map(e => `${e.day}: ${e.plays} plays`).join(", ")}>
      {[0, .5, 1].map(n => <g key={n}><line x1="48" x2="608" y1={175-n*145} y2={175-n*145} stroke="#49364c" />
        <text x="38" y={179-n*145} textAnchor="end" fill="#b3a5b7" fontSize="12">{Math.round(n*max)}</text></g>)}
      <polyline points={line} fill="none" stroke="#f2a6c9" strokeWidth="3" strokeLinejoin="round" />
      {points.map(p => <g key={p.day}><circle cx={p.x} cy={p.y} r="5" fill="#f2a6c9"><title>{p.day}: {p.plays} plays</title></circle>
        <text x={p.x} y="201" textAnchor="middle" fontSize="11" fill="#b3a5b7">{p.day.slice(5)}</text></g>)}
    </svg><details><summary>View daily values</summary>{entries.map(e => <p key={e.day}>{e.day} UTC · {e.plays} plays</p>)}</details></>
      : <p>No plays in this period.</p>}</div>;
}

export function ArtistChart({ entries = [] }) {
  const max = Math.max(1, ...entries.map(e => Number(e.plays)));
  return <div className="panel chart-panel"><h2>Top artists</h2><p className="inline-help">Recorded plays across public tracks</p>
    {entries.length ? <div className="chart-bars">{entries.map((entry,i) => <div key={entry.name}>
      <div><span>{entry.name}</span><b>{entry.plays}</b></div>
      <div className="chart-bar-track"><i style={{width: `${Number(entry.plays)/max*100}%`, background: colors[i % colors.length]}} /></div>
    </div>)}</div> : <p>No artist plays yet.</p>}</div>;
}
