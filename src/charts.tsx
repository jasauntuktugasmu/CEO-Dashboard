// Grafik ringan tanpa pustaka tambahan.
const WARNA = ["#a855f7", "#ff5b4d", "#34d399", "#60a5fa", "#fbbf24", "#f472b6"];

export function Batang({ data, format = (n: number) => String(Math.round(n)), warna, balik = false }:
  { data: { label: string; nilai: number; catatan?: string }[]; format?: (n: number) => string; warna?: string; balik?: boolean }) {
  const maks = Math.max(...data.map(d => d.nilai), 1);
  return (
    <div>
      {data.map((d, i) => (
        <div className="row" key={d.label + i}>
          <span className="l" title={d.label}>{d.label}</span>
          <div className="b"><i style={{ width: Math.max(4, (d.nilai / maks) * 100) + "%", background: warna ?? (balik ? `linear-gradient(90deg,#34d399,#a855f7 ${((d.nilai / maks) * 100).toFixed(0)}%,#ff5b4d)` : undefined) }} /></div>
          <span className="v">{format(d.nilai)}{d.catatan && <em> {d.catatan}</em>}</span>
        </div>
      ))}
    </div>
  );
}

export function Donat({ data, format = (n: number) => String(n) }: { data: { label: string; nilai: number }[]; format?: (n: number) => string }) {
  const total = data.reduce((a, d) => a + d.nilai, 0) || 1;
  let sudut = 0;
  const r = 70, c = 2 * Math.PI * r;
  return (
    <div className="donat">
      <svg viewBox="0 0 200 200" width="180" height="180">
        <circle cx="100" cy="100" r={r} fill="none" stroke="rgba(255,255,255,.06)" strokeWidth="26" />
        {data.map((d, i) => {
          const pj = (d.nilai / total) * c;
          const el = <circle key={d.label} cx="100" cy="100" r={r} fill="none" stroke={WARNA[i % WARNA.length]} strokeWidth="26"
            strokeDasharray={`${pj} ${c - pj}`} strokeDashoffset={-sudut} transform="rotate(-90 100 100)" />;
          sudut += pj;
          return el;
        })}
      </svg>
      <div>
        {data.map((d, i) => (
          <div key={d.label} className="leg"><i style={{ background: WARNA[i % WARNA.length] }} />{d.label}
            <b>{Math.round((d.nilai / total) * 100)}%</b><span className="sub"> {format(d.nilai)}</span></div>
        ))}
      </div>
    </div>
  );
}

export function Tren({ data, target }: { data: { label: string; nilai: number | null }[]; target?: number }) {
  const maks = Math.max(...data.map(d => d.nilai ?? 0), target ?? 0, 1) * 1.15;
  return (
    <div className="tren">
      {target && <div className="garis" style={{ bottom: (target / maks) * 100 + "%" }}><span>target {target}</span></div>}
      {data.map(d => (
        <div key={d.label} className="kol">
          <div className="isi">
            {d.nilai == null ? <i className="kosong" style={{ height: "100%" }} /> :
              <i style={{ height: (d.nilai / maks) * 100 + "%" }}><b>{d.nilai}</b></i>}
          </div>
          <span>{d.label}</span>
        </div>
      ))}
    </div>
  );
}
