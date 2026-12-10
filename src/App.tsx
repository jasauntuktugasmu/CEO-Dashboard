import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import {
  type Row, rp, rpSingkat, num, pct, namaBulan, tglPendek, bulanIni, hariIni,
  ringkasOrder, kampanyeTerbaru, satuanHasil, ringkasKonten, ringkasFollowers, ringkasLead, buatSinyal,
} from "./logic";
import { Batang, Donat, Tren } from "./charts";
import { Hitung, useReveal, Kursor, Progres, Marquee, Pecah } from "./motion";

const Maskot3D = lazy(() => import("./Maskot3D"));

type Data = Record<"target" | "kampanye" | "ig" | "kompetitor" | "followers" | "lead" | "keputusan" | "harga" | "catatan" | "riset", Row[]>;
const kosong: Data = { target: [], kampanye: [], ig: [], kompetitor: [], followers: [], lead: [], keputusan: [], harga: [], catatan: [], riset: [] };
const TABS = ["Ringkasan", "Iklan", "Konten", "Lead", "Kompetitor", "Keputusan"] as const;
type Tab = (typeof TABS)[number];

function Login() {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function masuk(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
    if (error) setErr("Email atau kata sandi salah.");
    setBusy(false);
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

function Kosong({ children }: { children: React.ReactNode }) {
  return <div className="kosong-box">{children}</div>;
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [siap, setSiap] = useState(false);
  const [peran, setPeran] = useState<string | null>(null);
  const [d, setD] = useState<Data>(kosong);
  const [tab, setTab] = useState<Tab>("Ringkasan");
  const [pesan, setPesan] = useState("");
  const [tema, setTema] = useState(() => document.documentElement.dataset.theme || "dark");
  function gantiTema() {
    const t = tema === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = t;
    localStorage.setItem("tema", t);
    setTema(t);
  }
  useEffect(() => { if (!pesan) return; const t = setTimeout(() => setPesan(""), 2500); return () => clearTimeout(t); }, [pesan]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setSiap(true); });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const muat = useCallback(async () => {
    const uid = session?.user.id;
    if (!uid) return;
    const q = (t: string, o: string, asc = true) => supabase.from(t).select("*").order(o, { ascending: asc });
    const [p, ...r] = await Promise.all([
      supabase.from("profiles").select("peran").eq("id", uid).maybeSingle(),
      q("ceo_target", "bulan"), q("meta_kampanye_snapshot", "diambil_pada"), q("ig_postingan", "tanggal", false),
      q("kompetitor", "prioritas"), q("follower_log", "tanggal"), q("sumber_lead", "tanggal", false),
      q("ceo_keputusan", "tanggal", false), q("harga_kompetitor", "tanggal_cek", false),
      q("catatan_ceo", "dibuat_pada", false), q("riset_log", "id", false),
    ]);
    setPeran(p.data?.peran ?? null);
    const k = Object.keys(kosong) as (keyof Data)[];
    setD(Object.fromEntries(k.map((key, i) => [key, r[i].data ?? []])) as Data);
  }, [session]);
  useEffect(() => { muat(); }, [muat]);

  const o = useMemo(() => ringkasOrder(d.target), [d.target]);
  const k = useMemo(() => kampanyeTerbaru(d.kampanye), [d.kampanye]);
  const c = useMemo(() => ringkasKonten(d.ig), [d.ig]);
  const f = useMemo(() => ringkasFollowers(d.followers), [d.followers]);
  const l = useMemo(() => ringkasLead(d.lead), [d.lead]);
  const sinyal = useMemo(() => buatSinyal(o, k, c, l, f), [o, k, c, l, f]);
  useReveal(tab, d);

  async function tulis(tabel: string, baris: Row, upsert = false) {
    const r = upsert ? await supabase.from(tabel).upsert(baris) : await supabase.from(tabel).insert(baris);
    setPesan(r.error ? "Gagal menyimpan: " + r.error.message : "Tersimpan ✓");
    if (!r.error) muat();
  }
  async function ubahStatus(id: number, status: string) {
    const r = await supabase.from("ceo_keputusan").update({ status }).eq("id", id);
    setPesan(r.error ? "Gagal: " + r.error.message : "Status diperbarui ✓");
    if (!r.error) muat();
  }

  if (!siap) return null;
  if (!session) return <Login />;
  const uid = session.user.id;
  const isCeo = peran === "ceo";
  const bisaTulis = isCeo || peran === "admin";
  const catatan = d.catatan[0];
  const riset = d.riset[0];

  // 6 bulan terakhir untuk tren order (bulan kosong tetap ditampilkan).
  const tren = Array.from({ length: 6 }, (_, i) => {
    const t = new Date(); t.setDate(1); t.setMonth(t.getMonth() - (5 - i));
    const iso = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-01`;
    const row = d.target.find(x => x.bulan === iso);
    return { label: t.toLocaleDateString("id-ID", { month: "short" }), nilai: row?.order_aktual ?? null };
  });
  const kartuOrder = o.kini ?? o.terakhir;

  return (
    <div className="wrap">
      <Progres /><Kursor />
      <nav>
        <div className="logo">Pembimbingmu<b>.</b>ceo</div>
        <div className="tabs">
          {TABS.map(x => <button key={x} className={"pill" + (tab === x ? " on" : "")} onClick={() => { setTab(x); setPesan(""); }}>{x}</button>)}
          <button className="pill tema" onClick={gantiTema} title="Ganti tema">{tema === "dark" ? "☀" : "☾"}</button>
          <button className="pill" onClick={() => supabase.auth.signOut()}>Keluar</button>
        </div>
      </nav>

      {!peran && <div className="tile" style={{ marginBottom: 20 }}>Akunmu belum punya peran, jadi data belum bisa dibuka. Minta CEO memberi peran.</div>}
      {pesan && <div className="toast">{pesan}</div>}

      <main key={tab}>
      {tab === "Ringkasan" && (<>
        <Suspense fallback={null}><Maskot3D /></Suspense>
        <span className="badge">{namaBulan(bulanIni()).toUpperCase()}</span>
        <h1><Pecah>Halo,</Pecah> <span><Pecah jeda={300}>CEO.</Pecah></span></h1>
        <p className="lead">{sinyal.filter(s => s.level === "merah").length
          ? `${sinyal.filter(s => s.level === "merah").length} hal butuh perhatianmu hari ini.`
          : "Tidak ada yang darurat. Fokus ke peluang di bawah."}</p>

        <Marquee isi={[
          `Target 100 order / bulan`, `Rp100 juta omzet`, `50K followers`,
          `Iklan ${k.periode ?? ""}: ${rpSingkat(k.biaya)}`, ...k.tujuan.map(t => `${t.label} ${rp(t.perHasil)}/${t.satuan}`),
          `${sinyal.length} sinyal hari ini`,
        ]} />

        <div className="grid g4" style={{ marginTop: 34 }}>
          <div className="tile">
            <small>Order {kartuOrder ? namaBulan(kartuOrder.bulan) : ""}</small>
            <div className="big"><Hitung nilai={kartuOrder?.order_aktual} /><span className="dari">/{kartuOrder?.target_order ?? 100}</span></div>
            <div className={"sub " + ((o.perubahan ?? 0) < 0 ? "warn" : "good")}>
              {o.kini ? (o.laju?.kurang ? `kurang ${o.laju.kurang} · ${o.laju.sisaHari} hari lagi` : "target tercapai") :
                `${namaBulan(bulanIni())} belum diisi${o.perubahan != null ? ` · ${pct(o.perubahan, 0)} vs bln lalu` : ""}`}
            </div>
            <div className="bar"><i style={{ width: Math.min(100, ((kartuOrder?.order_aktual ?? 0) / (kartuOrder?.target_order ?? 100)) * 100) + "%" }} /></div>
          </div>
          <div className="tile">
            <small>Iklan Meta · {k.periode ?? "periode"}</small>
            <div className="big"><Hitung nilai={k.biaya} format={rpSingkat} /></div>
            <div className="sub">{k.aktif.length} aktif · {k.tujuan.map(t => `${t.label} ${Math.round(t.porsi * 100)}%`).join(" · ")}</div>
            <div className="sub">{rp(k.cpl)}/lead · data {tglPendek(k.diambil)}</div>
          </div>
          <div className="tile">
            <small>Followers</small>
            <div className="big"><Hitung nilai={f.total} format={n => num(Math.round(n))} /></div>
            <div className="sub">{f.total == null ? "menunggu Metricool" : `${f.akun.length} akun`} · target 50.000</div>
            <div className="bar"><i style={{ width: Math.min(100, ((f.total ?? 0) / 50000) * 100) + "%" }} /></div>
          </div>
          <div className="tile">
            <small>Omzet {kartuOrder ? namaBulan(kartuOrder.bulan) : ""}</small>
            <div className="big"><Hitung nilai={kartuOrder?.omzet_aktual} format={rpSingkat} /></div>
            <div className="sub">target Rp100 jt</div>
            <div className="bar"><i style={{ width: Math.min(100, ((kartuOrder?.omzet_aktual ?? 0) / 1e8) * 100) + "%" }} /></div>
          </div>
        </div>

        <div className="grid g2" style={{ marginTop: 14 }}>
          <div className="tile">
            <small>Sinyal untuk diputuskan</small>
            <div className="sinyal">
              {sinyal.map((s, i) => (
                <div key={i} className={"sg " + s.level} onClick={() => s.tab && setTab(s.tab as Tab)}>
                  <i /><div><b>{s.judul}</b><p>{s.isi}</p></div>
                </div>))}
            </div>
          </div>
          <div className="tile">
            <small>Order 6 bulan terakhir</small>
            <Tren data={tren} target={100} />
            {isCeo && (<>
              <small style={{ display: "block", marginTop: 18 }}>Catat order bulanan</small>
              <Form onSubmit={v => tulis("ceo_target", { bulan: v.bulan, target_order: 100, order_aktual: Number(v.order), omzet_aktual: v.omzet ? Number(v.omzet) : null, target_omzet: 100000000 }, true)}
                fields={[{ n: "bulan", type: "date", def: bulanIni() }, { n: "order", type: "number", p: "Order" }, { n: "omzet", type: "number", p: "Omzet Rp", opt: true }]} />
            </>)}
          </div>
        </div>

        {isCeo && (
          <div className="tile" style={{ marginTop: 14 }}>
            <small>Catatan riset terakhir {catatan ? "· " + tglPendek(catatan.dibuat_pada) : ""}</small>
            {catatan ? (<>
              <p className="isi-catatan">{catatan.ringkasan}</p>
              {Array.isArray(catatan.rekomendasi) && catatan.rekomendasi.map((r: Row, i: number) => (
                <div className="dec" key={i}><div className="n">{i + 1}</div><div><b>{r.judul}</b><p>{r.alasan}</p></div></div>))}
            </>) : <Kosong>Riset otomatis belum berjalan. Setelah tugas terjadwal Senin/Rabu/Jumat 09.30 aktif dengan konektornya, ringkasan muncul di sini.</Kosong>}
            {riset && <div className="sub" style={{ marginTop: 10 }}>Riset terakhir tercatat: {tglPendek(riset.dijalankan_pada)}</div>}
          </div>)}
      </>)}

      {tab === "Iklan" && (<>
        <h2>Iklan Meta</h2>
        <p className="sec">{k.daftar.length} kampanye berbiaya · {k.periode ?? ""} · total {rp(k.biaya)} · {k.aktif.length} sedang tayang · data per {tglPendek(k.diambil)}</p>
        <div className="grid g3">
          {k.tujuan.map(t => (
            <div className="tile" key={t.label}>
              <small>{t.label} · {t.jumlah} kampanye{t.aktif ? ` · ${t.aktif} aktif` : ""}</small>
              <div className="big"><Hitung nilai={t.perHasil ?? 0} format={rp} /></div>
              <div className="sub">per {t.satuan} · {num(t.hasil)} {t.satuan} dari {rp(t.biaya)}</div>
              <div className="bar"><i style={{ width: Math.round(t.porsi * 100) + "%" }} /></div>
              <div className="sub">{Math.round(t.porsi * 100)}% anggaran</div>
            </div>))}
        </div>
        <div className="grid g2" style={{ marginTop: 14 }}>
          <div className="tile"><small>Biaya per lead · hanya kampanye Lead (makin pendek makin bagus)</small>
            <Batang balik data={k.daftar.filter(x => x.tujuan === "Lead" && x.hasil > 0).sort((a, b) => a.biaya_per_hasil - b.biaya_per_hasil)
              .map(x => ({ label: x.kampanye, nilai: Number(x.biaya_per_hasil), catatan: x.status === "Aktif" ? "● aktif" : "" }))} format={rpSingkat} />
          </div>
          <div className="tile"><small>Ke mana uang iklan pergi</small>
            <Donat data={k.tujuan.map(t => ({ label: t.label, nilai: t.biaya }))} format={rpSingkat} />
          </div>
        </div>
        <div className="tile" style={{ marginTop: 14 }}><table><thead><tr><th>Kampanye</th><th>Tujuan</th><th>Status</th><th>Biaya</th><th>Hasil</th><th>Per hasil</th><th>vs rata² tujuan</th><th>CTR</th></tr></thead><tbody>
          {k.daftar.map(x => {
            const r = k.rataTujuan[x.tujuan];
            const beda = r && x.biaya_per_hasil ? ((x.biaya_per_hasil - r) / r) * 100 : null;
            return <tr key={x.id}><td>{x.kampanye}</td><td>{x.tujuan}</td><td><span className={"st" + (x.status === "Aktif" ? " a" : "")}>{x.status}</span></td>
              <td>{rp(x.biaya)}</td><td>{x.hasil ? `${num(x.hasil)} ${satuanHasil(x.tujuan)}` : <span className="warn">0</span>}</td><td>{rp(x.biaya_per_hasil)}</td>
              <td className={beda != null && beda < 0 ? "good" : "warn"}>{pct(beda, 0)}</td><td>{x.ctr}%</td></tr>;
          })}
        </tbody></table>
        <p className="sub" style={{ marginTop: 10 }}>Traffic dihitung per kunjungan profil, Chat WA per percakapan dimulai, Lead per lead website (pixel). Ketiganya tidak bisa dibandingkan langsung: yang jadi order dicek di tab Lead.</p></div>
      </>)}

      {tab === "Konten" && (<>
        <h2>Konten</h2>
        <p className="sec">{d.ig.length} postingan · diukur dari <b>{c.metrik}</b>{!c.adaViews && " (views, retensi, dan hook terisi setelah Metricool sinkron)"} · median {num(Math.round(c.med))}</p>
        <div className="grid g2">
          <div className="tile"><small>Rata-rata {c.metrik} per tipe</small>
            <Batang data={c.tipe.map(t => ({ label: t.label, nilai: t.rata, catatan: `(${t.jumlah} post)` }))} format={n => num(Math.round(n))} />
            <p className="sub" style={{ marginTop: 10 }}>Porsi promo {Math.round(c.porsiPromo * 100)}% dari postingan.</p>
          </div>
          <div className="tile"><small>{c.adaViews ? "Porsi views per platform" : "Postingan per platform"}</small>
            <Donat data={c.platform} format={num} />
          </div>
        </div>
        <div className="grid g2b" style={{ marginTop: 14 }}>
          <div className="tile win"><small>Winning: layak diulang</small>
            {c.winning.length ? c.winning.map(p => (
              <div className="post" key={p.media_id}><div><b>{p.ringkasan}</b><span className="sub">{p.akun} · {p.tipe} · {tglPendek(p.tanggal)}</span><em>{p.alasan}</em></div><span className="angka">{num(p.skor)}</span></div>
            )) : <Kosong>Belum ada konten yang jauh di atas median.</Kosong>}
          </div>
          <div className="tile lose"><small>Worst: cek hook 3 detik / ganti sudut</small>
            {c.worst.length ? c.worst.map(p => (
              <div className="post" key={p.media_id}><div><b>{p.ringkasan}</b><span className="sub">{p.akun} · {p.tipe} · {tglPendek(p.tanggal)}</span><em>{p.alasan}</em></div><span className="angka warn">{num(p.skor)}</span></div>
            )) : <Kosong>Belum ada.</Kosong>}
          </div>
        </div>
        <div className="tile" style={{ marginTop: 14 }}><small>Semua postingan</small><table><thead><tr><th>Tanggal</th><th>Konten</th><th>Tipe</th><th>Views</th><th>Like</th><th>Komen</th><th>Simpan</th><th>Hook</th><th>Retensi</th></tr></thead><tbody>
          {c.urut.map(p => <tr key={p.media_id}><td>{tglPendek(p.tanggal)}</td><td>{p.permalink ? <a href={p.permalink} target="_blank" rel="noreferrer">{p.ringkasan}</a> : p.ringkasan}</td><td>{p.tipe}</td>
            <td>{num(p.views)}</td><td>{num(p.likes)}</td><td>{num(p.komentar)}</td><td>{num(p.saves)}</td>
            <td>{p.view_rate != null ? Math.round(p.view_rate) + "%" : "—"}</td><td>{p.retensi != null ? Math.round(p.retensi) + "%" : "—"}</td></tr>)}
        </tbody></table></div>
        <h2>Followers</h2>
        <div className="tile">
          {f.akun.length ? <Batang data={f.akun.map(a => ({ label: `${a.akun} (${a.platform})`, nilai: a.followers, catatan: a.naik != null ? `${a.naik >= 0 ? "+" : ""}${a.naik}` : "" }))} format={num} />
            : <Kosong>Belum ada catatan. Metricool (IG pembimbingmu.co) sedang sinkron, atau isi manual di bawah.</Kosong>}
          <Form onSubmit={v => tulis("follower_log", { akun: v.akun, platform: v.platform, tanggal: v.tanggal, followers: Number(v.followers), dicatat_oleh: uid })}
            fields={[{ n: "akun", p: "Akun, mis. pembimbingmu.co" }, { n: "platform", sel: ["instagram", "tiktok"] }, { n: "tanggal", type: "date", def: hariIni() }, { n: "followers", type: "number", p: "Followers" }]} />
        </div>
      </>)}

      {tab === "Lead" && (<>
        <h2>Sumber lead</h2><p className="sec">Satu baris per chat masuk. Ini satu-satunya cara membuktikan kanal mana yang benar-benar menghasilkan order.</p>
        <div className="grid g2">
          <div className="tile"><small>Lead per sumber</small>
            {l.total ? <Batang data={l.sumber.map(s => ({ label: s.label, nilai: s.lead, catatan: `closing ${Math.round(s.rasio * 100)}%` }))} format={num} />
              : <Kosong>Belum ada catatan lead. Minta admin mengisi form di bawah setiap ada chat baru.</Kosong>}
          </div>
          <div className="tile"><small>Nilai closing per sumber</small>
            {l.sumber.some(s => s.nilai) ? <Donat data={l.sumber.filter(s => s.nilai).map(s => ({ label: s.label, nilai: s.nilai }))} format={rpSingkat} />
              : <Kosong>Isi nilai saat status Closing supaya terlihat kanal paling menguntungkan.</Kosong>}
          </div>
        </div>
        <div className="tile" style={{ marginTop: 14 }}>
          {bisaTulis && <Form onSubmit={v => tulis("sumber_lead", { tanggal: v.tanggal, sumber: v.sumber, konten: v.konten || null, status: v.status, nilai: v.nilai ? Number(v.nilai) : null, dicatat_oleh: uid })}
            fields={[{ n: "tanggal", type: "date", def: hariIni() }, { n: "sumber", sel: ["TikTok", "IG organik", "Iklan Meta", "Teman/referral", "Google", "Lainnya"] }, { n: "konten", p: "Dari konten apa? (opsional)", opt: true }, { n: "status", sel: ["Lead", "Closing", "Batal"] }, { n: "nilai", type: "number", p: "Nilai Rp", opt: true }]} />}
          <table style={{ marginTop: 10 }}><thead><tr><th>Tanggal</th><th>Sumber</th><th>Konten</th><th>Status</th><th>Nilai</th></tr></thead><tbody>
            {d.lead.slice(0, 30).map(x => <tr key={x.id}><td>{tglPendek(x.tanggal)}</td><td>{x.sumber}</td><td>{x.konten ?? "—"}</td><td>{x.status}</td><td>{rp(x.nilai)}</td></tr>)}
          </tbody></table>
        </div>
      </>)}

      {tab === "Kompetitor" && (<>
        <h2>Kompetitor</h2><p className="sec">Diurutkan dari prioritas tertinggi.</p>
        <div className="grid g3">
          {d.kompetitor.map(x => {
            const h = d.harga.filter(y => y.kompetitor_nama?.toLowerCase() === x.nama.toLowerCase());
            return <div className="tile" key={x.id}><small>#{x.prioritas ?? "-"} · {x.platform}</small><h4>{x.nama}</h4>
              <p className="sub">{x.catatan || "—"}</p>
              <div className="sub" style={{ marginTop: 8 }}>{h.length ? h.slice(0, 3).map(y => `${y.paket}: ${rp(y.harga)}`).join(" · ") : "Harga belum dicatat"}</div>
              {x.url && <a className="sub" href={x.url} target="_blank" rel="noreferrer">buka profil ↗</a>}</div>;
          })}
        </div>
        <div className="tile" style={{ marginTop: 14 }}><small>Catat harga kompetitor</small>
          {bisaTulis ? <Form onSubmit={v => tulis("harga_kompetitor", { kompetitor_nama: v.nama, paket: v.paket, harga: Number(v.harga), tanggal_cek: v.tanggal, catatan: v.catatan || null, dicatat_oleh: uid })}
            fields={[{ n: "nama", sel: d.kompetitor.map(x => x.nama) }, { n: "paket", p: "Paket, mis. Bimbingan Bab 1-3" }, { n: "harga", type: "number", p: "Harga Rp" }, { n: "tanggal", type: "date", def: hariIni() }, { n: "catatan", p: "Catatan", opt: true }]} />
            : <p className="sub">Hanya CEO dan admin.</p>}
        </div>
      </>)}

      {tab === "Keputusan" && (<>
        <h2>Keputusan</h2><p className="sec">Apa yang diputuskan, siapa yang mengerjakan, kapan tenggatnya.</p>
        {!isCeo ? <div className="tile">Hanya CEO yang bisa membuka bagian ini.</div> : (
          <div className="tile">
            <Form onSubmit={v => tulis("ceo_keputusan", { tanggal: v.tanggal, judul: v.judul, alasan: v.alasan || null, penanggung_jawab: v.pj || null, tenggat: v.tenggat || null, status: "Berjalan" })}
              fields={[{ n: "tanggal", type: "date", def: hariIni() }, { n: "judul", p: "Keputusan" }, { n: "alasan", p: "Alasan", opt: true }, { n: "pj", p: "PJ: admin / sosmed / ops", opt: true }, { n: "tenggat", type: "date", opt: true }]} />
            {d.keputusan.length ? d.keputusan.map(x => {
              const telat = x.tenggat && x.status !== "Selesai" && x.tenggat < hariIni();
              return <div className="dec" key={x.id}><div className={"n" + (x.status === "Selesai" ? " ok" : telat ? " bad" : "")}>{x.status === "Selesai" ? "✓" : "•"}</div>
                <div style={{ flex: 1 }}><b>{x.judul}</b><p>{x.alasan}</p>
                  <p className="sub">{x.penanggung_jawab ?? "tanpa PJ"} · tenggat {tglPendek(x.tenggat)} {telat && <span className="warn">· terlambat</span>}</p></div>
                {x.status !== "Selesai" && <button className="pill" onClick={() => ubahStatus(x.id, "Selesai")}>Tandai selesai</button>}</div>;
            }) : <Kosong>Belum ada keputusan. Ambil dari "Sinyal untuk diputuskan" di Ringkasan.</Kosong>}
          </div>)}
      </>)}
      </main>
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
      fields.forEach(x => (v[x.n] = String(fd.get(x.n) ?? "")));
      onSubmit(v); e.currentTarget.reset();
    }}>
      {fields.map(x => x.sel
        ? <select key={x.n} name={x.n}>{x.sel.map(o => <option key={o}>{o}</option>)}</select>
        : <input key={x.n} name={x.n} type={x.type ?? "text"} placeholder={x.p} defaultValue={x.def} required={!x.opt} />)}
      <button className="cta">Simpan</button>
    </form>
  );
}
