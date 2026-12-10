// Grafik ringan tanpa pustaka tambahan.
const WARNA = ["var(--c1)", "var(--c2)", "var(--c3)", "var(--c4)", "var(--c5)", "var(--c6)"];

export function Batang({ data, format = (n: number) => String(Math.round(n)), warna, balik = false }:
  { data: { label: string; nilai: number; catatan?: string }[]; format?: (n: number) => string; warna?: string; balik?: boolean }) {
  const maks = Math.max(...data.map(d => d.nilai), 1);
  return (
    <div>
      {data.map((d, i) => (
        <div className="row" key={d.label + i}>
          <span className="l" title={d.label}>{d.label}</span>
          <div className="b"><i style={{ width: Math.max(4, (d.nilai / maks) * 100) + "%", background: warna ?? (balik ? (d.nilai / maks > 0.6 ? "var(--ember)" : d.nilai / maks < 0.4 ? "var(--ok)" : undefined) : undefined) }} /></div>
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
        <circle cx="100" cy="100" r={r} fill="none" stroke="var(--soft2)" strokeWidth="18" />
        {data.map((d, i) => {
          const pj = (d.nilai / total) * c;
          const el = <circle key={d.label} cx="100" cy="100" r={r} fill="none" stroke={WARNA[i % WARNA.length]} strokeWidth="18"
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

export function Tren({ data, target, aktif, onPilih, format = (n: number) => String(n), rapat = false }:
  { data: { label: string; nilai: number | null; kunci?: string }[]; target?: number; aktif?: string; onPilih?: (k: string) => void; format?: (n: number) => string; rapat?: boolean }) {
  const maks = Math.max(...data.map(d => d.nilai ?? 0), target ?? 0, 1) * 1.15;
  return (
    <div className={"tren" + (rapat ? " rapat" : "")}>
      {target && <div className="garis" style={{ bottom: (target / maks) * 100 + "%" }}><span>target {format(target)}</span></div>}
      {data.map(d => (
        <div key={d.kunci ?? d.label} className={"kol" + (aktif && d.kunci === aktif ? " on" : "")} onClick={() => d.kunci && onPilih?.(d.kunci)}>
          <div className="isi">
            {d.nilai == null ? <i className="kosong" style={{ height: "100%" }} /> :
              <i style={{ height: (d.nilai / maks) * 100 + "%" }}><b>{format(d.nilai)}</b></i>}
          </div>
          <span>{d.label}</span>
        </div>
      ))}
    </div>
  );
}

/** Dua batang berdampingan per kolom (mis. lead vs closing). */
export function Duo({ data, nama = ["Lead", "Closing"], rapat = false }:
  { data: { label: string; a: number; b: number }[]; nama?: [string, string]; rapat?: boolean }) {
  const maks = Math.max(...data.map(d => Math.max(d.a, d.b)), 1) * 1.15;
  return (<>
    <div className={"tren duo" + (rapat ? " rapat" : "")}>
      {data.map(d => (
        <div key={d.label} className="kol">
          <div className="isi">
            <i style={{ height: (d.a / maks) * 100 + "%" }}>{!rapat && <b>{d.a}</b>}</i>
            <i className="b2" style={{ height: (d.b / maks) * 100 + "%" }}>{!rapat && <b>{d.b}</b>}</i>
          </div>
          <span>{d.label}</span>
        </div>
      ))}
    </div>
    <div className="leg2"><span><i style={{ background: "var(--tx)" }} />{nama[0]}</span><span><i style={{ background: "var(--acc)" }} />{nama[1]}</span></div>
  </>);
}
