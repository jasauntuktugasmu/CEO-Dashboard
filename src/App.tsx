import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";

type Row = Record<string, any>;
type Data = {
  target: Row[]; kampanye: Row[]; ig: Row[]; kompetitor: Row[];
  followers: Row[]; lead: Row[]; keputusan: Row[]; harga: Row[];
};
const kosong: Data = { target: [], kampanye: [], ig: [], kompetitor: [], followers: [], lead: [], keputusan: [], harga: [] };

const rp = (n: number | null | undefined) => (n == null ? "—" : "Rp" + Math.round(Number(n)).toLocaleString("id-ID"));
const num = (n: number | null | undefined) => (n == null ? "—" : Number(n).toLocaleString("id-ID"));
const bulanIni = () => new Date().toISOString().slice(0, 7) + "-01";
const TABS = ["Ringkasan", "Iklan", "Instagram", "Kompetitor", "Lead", "Keputusan"] as const;
type Tab = (typeof TABS)[number];

function Login() {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function masuk(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
    if (error) setErr("Email atau kata sandi salah."); setBusy(false);
  }
  return (
    <div className="center"><form className="box" onSubmit={masuk}>
      <div className="logo">Pembimbingmu<b>.</b>ceo</div>
      <h3>Masuk ke ruang CEO</h3>
      <input type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} required />
      <input type="password" placeholder="Kata sandi" value={pw} onChange={e => setPw(e.target.value)} required />
      <button className="cta" disabled={busy}>{busy ? "Masuk..." : "Masuk"}</button>
      {err && <div className="err">{err}</div>}
    </form></div>
  );
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [siap, setSiap] = useState(false);
  const [peran, setPeran] = useState<string | null>(null);
  const [d, setD] = useState<Data>(kosong);
  const [tab, setTab] = useState<Tab>("Ringkasan");
  const [pesan, setPesan] = useState("");

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setSiap(true); });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const muat = useCallback(async () => {
    const q = (t: string, o?: string, asc = true) => {
      let r = supabase.from(t).select("*");
      if (o) r = r.order(o, { ascending: asc });
      return r;
    };
    const uid = session?.user.id;
    if (!uid) return;
    const [p, target, kampanye, ig, kompetitor, followers, lead, keputusan, harga] = await Promise.all([
      supabase.from("profiles").select("peran").eq("id", uid).maybeSingle(),
      q("ceo_target", "bulan"), q("meta_kampanye_snapshot", "biaya", false), q("ig_postingan", "tanggal"),
      q("kompetitor", "prioritas", true), q("follower_log", "tanggal"), q("sumber_lead", "tanggal"),
      q("ceo_keputusan", "tanggal"), q("harga_kompetitor", "tanggal_cek"),
    ]);
    setPeran(p.data?.peran ?? null);
    setD({
      target: target.data ?? [], kampanye: kampanye.data ?? [], ig: ig.data ?? [], kompetitor: kompetitor.data ?? [],
      followers: followers.data ?? [], lead: lead.data ?? [], keputusan: keputusan.data ?? [], harga: harga.data ?? [],
    });
  }, [session]);

  useEffect(() => { muat(); }, [muat]);

  async function simpan(tabel: string, baris: Row) {
    const { error } = await supabase.from(tabel).insert(baris);
    setPesan(error ? "Gagal menyimpan: " + error.message : "Tersimpan.");
    if (!error) muat();
  }

  if (!siap) return null;
  if (!session) return <Login />;

  const t = d.target.find(x => x.bulan === bulanIni()) ?? d.target[d.target.length - 1];
  const labelBulan = t ? new Date(t.bulan).toLocaleDateString("id-ID", { month: "long", year: "numeric" }) : "";
  const targetOrder = t?.target_order ?? 100;
  const aktual = t?.order_aktual ?? 0;
  const totalBiaya = d.kampanye.reduce((a, k) => a + Number(k.biaya), 0);
  const totalLead = d.kampanye.reduce((a, k) => a + (k.hasil ?? 0), 0);
  const cpl = totalLead ? totalBiaya / totalLead : null;
  const terbaik = [...d.kampanye].filter(k => k.hasil > 0).sort((a, b) => a.biaya_per_hasil - b.biaya_per_hasil)[0];
  const rata = (tipe: string) => {
    const x = d.ig.filter(p => p.tipe === tipe);
    return x.length ? x.reduce((a, p) => a + p.likes, 0) / x.length : 0;
  };
  const rEdu = rata("Edukasi"), rPromo = rata("Promo"), rInt = rata("Internal");
  const maks = Math.max(rEdu, rPromo, rInt, 1);
  const fol = (akun: string, platform: string) =>
    [...d.followers].filter(f => f.akun === akun && f.platform === platform).sort((a, b) => b.tanggal.localeCompare(a.tanggal))[0];
  const folTotal = d.followers.length ? [...new Set(d.followers.map(f => f.akun + "|" + f.platform))]
    .reduce((a, k) => a + (fol(k.split("|")[0], k.split("|")[1])?.followers ?? 0), 0) : null;
  const sd = d.lead.reduce<Record<string, number>>((a, l) => { a[l.sumber] = (a[l.sumber] ?? 0) + 1; return a; }, {});
  const bisaTulis = peran === "ceo" || peran === "admin";

  return (
    <div className="wrap">
      <nav>
        <div className="logo">Pembimbingmu<b>.</b>ceo</div>
        <div className="tabs">
          {TABS.map(x => <button key={x} className={"pill" + (tab === x ? " on" : "")} onClick={() => { setTab(x); setPesan(""); }}>{x}</button>)}
          <button className="pill" onClick={() => supabase.auth.signOut()}>Keluar</button>
        </div>
      </nav>

      {!peran && <div className="tile" style={{ marginBottom: 20 }}>Akunmu belum punya peran, jadi data belum bisa dibuka. Minta CEO memberi peran.</div>}
      {pesan && <div className="sub" style={{ marginBottom: 12 }}>{pesan}</div>}

      {tab === "Ringkasan" && (<>
        <span className="badge">{new Date().toLocaleDateString("id-ID", { month: "long", year: "numeric" }).toUpperCase()}</span>
        <h1>Halo, <span>CEO.</span></h1>
        <div className="grid g4">
          <div className="tile"><small>Order {labelBulan || "bulan ini"}</small><div className="big">{aktual}</div>
            <div className="sub">target {targetOrder} / bulan</div>
            <div className="bar"><i style={{ width: Math.min(100, (aktual / targetOrder) * 100) + "%" }} /></div></div>
          <div className="tile"><small>Biaya per lead</small><div className="big">{rp(cpl)}</div>
            <div className="sub good">{terbaik ? "terbaik: " + rp(terbaik.biaya_per_hasil) : ""}</div></div>
          <div className="tile"><small>Followers (terakhir dicatat)</small><div className="big">{num(folTotal)}</div>
            <div className="sub">target 50.000</div>
            <div className="bar"><i style={{ width: Math.min(100, ((folTotal ?? 0) / 50000) * 100) + "%" }} /></div></div>
          <div className="tile"><small>Omzet {labelBulan || "bulan ini"}</small><div className="big">{rp(t?.omzet_aktual)}</div><div className="sub">target Rp100.000.000</div></div>
        </div>
        {peran === "ceo" && (
          <div className="tile" style={{ marginTop: 14 }}>
            <small>Catat order bulanan</small>
            <Form onSubmit={async v => {
              const { error } = await supabase.from("ceo_target").upsert({ bulan: v.bulan, target_order: 100, order_aktual: Number(v.order), omzet_aktual: v.omzet ? Number(v.omzet) : null });
              setPesan(error ? "Gagal menyimpan: " + error.message : "Tersimpan."); if (!error) muat();
            }} fields={[{ n: "bulan", type: "date", def: bulanIni() }, { n: "order", type: "number", p: "Jumlah order" }, { n: "omzet", type: "number", p: "Omzet Rp (opsional)", opt: true }]} />
          </div>)}
        <h2>Konten</h2><p className="sec">Rata-rata like per tipe postingan.</p>
        <div className="tile">
          {[["Edukasi", rEdu], ["Promo", rPromo], ["Internal", rInt]].map(([n, v]) => (
            <div className="row" key={n as string}><span className="l">{n}</span>
              <div className="b"><i style={{ width: ((v as number) / maks) * 100 + "%" }}>{Math.round(v as number)}</i></div></div>))}
        </div>
      </>)}

      {tab === "Iklan" && (<>
        <h2>Iklan Meta</h2><p className="sec">{d.kampanye.length} kampanye, total {rp(totalBiaya)}, {num(totalLead)} lead.</p>
        <div className="tile"><table><thead><tr><th>Kampanye</th><th>Status</th><th>Biaya</th><th>Lead</th><th>Per lead</th><th>CTR</th></tr></thead><tbody>
          {d.kampanye.map(k => <tr key={k.id}><td>{k.kampanye}</td><td><span className={"st" + (k.status === "Aktif" ? " a" : "")}>{k.status}</span></td>
            <td>{rp(k.biaya)}</td><td>{num(k.hasil)}</td><td>{rp(k.biaya_per_hasil)}</td><td>{k.ctr}%</td></tr>)}
        </tbody></table></div>
      </>)}

      {tab === "Instagram" && (<>
        <h2>Instagram</h2><p className="sec">Postingan terbaru dan catatan followers.</p>
        <div className="tile"><table><thead><tr><th>Tanggal</th><th>Ringkasan</th><th>Tipe</th><th>Like</th><th>Komentar</th></tr></thead><tbody>
          {[...d.ig].reverse().map(p => <tr key={p.media_id}><td>{p.tanggal}</td><td>{p.ringkasan}</td><td>{p.tipe}</td><td>{p.likes}</td><td>{p.komentar}</td></tr>)}
        </tbody></table></div>
        <h2>Catat followers</h2>
        <div className="tile">
          <table><thead><tr><th>Akun</th><th>Platform</th><th>Tanggal</th><th>Followers</th></tr></thead><tbody>
            {[...d.followers].reverse().slice(0, 10).map(f => <tr key={f.id}><td>{f.akun}</td><td>{f.platform}</td><td>{f.tanggal}</td><td>{num(f.followers)}</td></tr>)}
          </tbody></table>
          <Form onSubmit={v => simpan("follower_log", { akun: v.akun, platform: v.platform, tanggal: v.tanggal, followers: Number(v.followers), dicatat_oleh: session.user.id })}
            fields={[{ n: "akun", p: "Akun, mis. pembimbingmu.co" }, { n: "platform", sel: ["instagram", "tiktok"] }, { n: "tanggal", type: "date", def: new Date().toISOString().slice(0, 10) }, { n: "followers", type: "number", p: "Jumlah followers" }]} />
        </div>
      </>)}

      {tab === "Kompetitor" && (<>
        <h2>Kompetitor</h2><p className="sec">Yang dipantau.</p>
        <div className="tile"><table><thead><tr><th>Nama</th><th>Platform</th><th>Catatan</th></tr></thead><tbody>
          {d.kompetitor.map(k => <tr key={k.id}><td>{k.nama}</td><td>{k.platform}</td><td>{k.catatan}</td></tr>)}
        </tbody></table></div>
        <h2>Harga kompetitor</h2>
        <div className="tile"><table><thead><tr><th>Kompetitor</th><th>Paket</th><th>Harga</th><th>Dicek</th></tr></thead><tbody>
          {d.harga.map(h => <tr key={h.id}><td>{h.kompetitor_nama}</td><td>{h.paket}</td><td>{rp(h.harga)}</td><td>{h.tanggal_cek}</td></tr>)}
        </tbody></table>
          {bisaTulis && <Form onSubmit={v => simpan("harga_kompetitor", { kompetitor_nama: v.nama, paket: v.paket, harga: Number(v.harga), tanggal_cek: v.tanggal, dicatat_oleh: session.user.id })}
            fields={[{ n: "nama", p: "Nama kompetitor" }, { n: "paket", p: "Paket" }, { n: "harga", type: "number", p: "Harga (Rp)" }, { n: "tanggal", type: "date", def: new Date().toISOString().slice(0, 10) }]} />}
        </div>
      </>)}

      {tab === "Lead" && (<>
        <h2>Sumber lead</h2><p className="sec">Catat dari mana tiap lead datang. Ini yang menjawab kenapa TikTok naik.</p>
        <div className="tile">
          <div className="sub" style={{ marginBottom: 10 }}>{Object.entries(sd).map(([s, n]) => `${s}: ${n}`).join(" · ") || "Belum ada catatan."}</div>
          <table><thead><tr><th>Tanggal</th><th>Sumber</th><th>Konten</th><th>Status</th><th>Nilai</th></tr></thead><tbody>
            {[...d.lead].reverse().slice(0, 30).map(l => <tr key={l.id}><td>{l.tanggal}</td><td>{l.sumber}</td><td>{l.konten}</td><td>{l.status}</td><td>{rp(l.nilai)}</td></tr>)}
          </tbody></table>
          {bisaTulis && <Form onSubmit={v => simpan("sumber_lead", { tanggal: v.tanggal, sumber: v.sumber, konten: v.konten, status: v.status, nilai: v.nilai ? Number(v.nilai) : null, dicatat_oleh: session.user.id })}
            fields={[{ n: "tanggal", type: "date", def: new Date().toISOString().slice(0, 10) }, { n: "sumber", sel: ["IG organik", "TikTok", "Iklan Meta", "Teman/referral", "Lainnya"] }, { n: "konten", p: "Konten pemicu (opsional)", opt: true }, { n: "status", sel: ["Lead", "Closing", "Batal"] }, { n: "nilai", type: "number", p: "Nilai Rp (opsional)", opt: true }]} />}
        </div>
      </>)}

      {tab === "Keputusan" && (<>
        <h2>Keputusan</h2><p className="sec">Catatan keputusan CEO dan siapa yang mengerjakan.</p>
        {peran !== "ceo" ? <div className="tile">Hanya CEO yang bisa membuka bagian ini.</div> : (
          <div className="tile"><table><thead><tr><th>Tanggal</th><th>Keputusan</th><th>Alasan</th><th>PJ</th><th>Tenggat</th><th>Status</th></tr></thead><tbody>
            {[...d.keputusan].reverse().map(k => <tr key={k.id}><td>{k.tanggal}</td><td>{k.judul}</td><td>{k.alasan}</td><td>{k.penanggung_jawab}</td><td>{k.tenggat ?? "—"}</td><td>{k.status}</td></tr>)}
          </tbody></table>
            <Form onSubmit={v => simpan("ceo_keputusan", { tanggal: v.tanggal, judul: v.judul, alasan: v.alasan, penanggung_jawab: v.pj, tenggat: v.tenggat || null })}
              fields={[{ n: "tanggal", type: "date", def: new Date().toISOString().slice(0, 10) }, { n: "judul", p: "Keputusan" }, { n: "alasan", p: "Alasan", opt: true }, { n: "pj", p: "Penanggung jawab", opt: true }, { n: "tenggat", type: "date", opt: true }]} />
          </div>)}
      </>)}
    </div>
  );
}

type Field = { n: string; p?: string; type?: string; sel?: string[]; def?: string; opt?: boolean };
function Form({ fields, onSubmit }: { fields: Field[]; onSubmit: (v: Record<string, string>) => void }) {
  return (
    <form className="f" onSubmit={e => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const v: Record<string, string> = {};
      fields.forEach(f => (v[f.n] = String(fd.get(f.n) ?? "")));
      onSubmit(v); e.currentTarget.reset();
    }}>
      {fields.map(f => f.sel
        ? <select key={f.n} name={f.n}>{f.sel.map(o => <option key={o}>{o}</option>)}</select>
        : <input key={f.n} name={f.n} type={f.type ?? "text"} placeholder={f.p} defaultValue={f.def} required={!f.opt} />)}
      <button className="cta">Simpan</button>
    </form>
  );
}
