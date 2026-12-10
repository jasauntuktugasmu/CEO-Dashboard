import { lazy, Suspense, useRef, useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import {
  type Row, rp, rpSingkat, num, pct, namaBulan, tglPendek, bulanIni, hariIni,
  ringkasOrder, kampanyeTerbaru, satuanHasil, bulanan, type Bulan, ringkasKonten, ringkasFollowers, ringkasLead, buatSinyal,
} from "./logic";
import { Batang, Donat, Tren, Duo } from "./charts";
import { Hitung, useReveal, Kursor, Progres, Marquee, Pecah } from "./motion";

const Maskot3D = lazy(() => import("./Maskot3D"));

type Data = Record<"target" | "kampanye" | "ig" | "kompetitor" | "followers" | "lead" | "keputusan" | "harga" | "catatan" | "riset" | "crm" | "keu" | "kanal" | "sinkron" | "iklan", Row[]>;
const kosong: Data = { target: [], kampanye: [], ig: [], kompetitor: [], followers: [], lead: [], keputusan: [], harga: [], catatan: [], riset: [], crm: [], keu: [], kanal: [], sinkron: [], iklan: [] };
const BLN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const labelBulan = (iso: string, thn = false) => BLN[Number(iso.slice(5, 7)) - 1] + (thn ? " " + iso.slice(2, 4) : "");

/** Deretan tombol bulan Jan–Des per tahun; titik hijau = ada data. */
function PilihBulan({ bln, pilih, setPilih, tambah = [] }: { bln: Bulan[]; pilih: string; setPilih: (b: string) => void; tambah?: string[] }) {
  const ada = new Set([...bln.filter(b => b.order != null || b.omzet != null || b.leads != null).map(b => b.bulan), ...tambah]);
  const awal = Number((bln[0]?.bulan ?? bulanIni()).slice(0, 4));
  const kini = bulanIni();
  const tahun = Array.from({ length: Number(kini.slice(0, 4)) - awal + 1 }, (_, i) => awal + i);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>(".pill.on");
    if (el && ref.current) ref.current.scrollTo({ left: el.offsetLeft - ref.current.clientWidth / 2 + el.clientWidth / 2, behavior: "smooth" });
  }, [pilih, bln.length]);
  return (
    <div className="bulan" ref={ref}>
      {tahun.map(t => [
        <span className="thn" key={"t" + t}>{t}</span>,
        ...BLN.map((_, i) => {
          const iso = `${t}-${String(i + 1).padStart(2, "0")}-01`;
          if (iso > kini) return null;
          return <button key={iso} className={"pill" + (iso === pilih ? " on" : "") + (ada.has(iso) ? " ada" : "")} onClick={() => setPilih(iso)}>{BLN[i]}</button>;
        }),
      ])}
    </div>
  );
}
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
  const [bulanPilih, setBulanPilih] = useState(bulanIni());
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
      q("crm_harian", "tanggal"), q("keuangan_bulanan", "bulan"), q("crm_order_sumber", "bulan"), q("sinkron_log", "sumber"), q("iklan_bulanan", "bulan"),
    ]);
    setPeran(p.data?.peran ?? null);
    const k = Object.keys(kosong) as (keyof Data)[];
    setD(Object.fromEntries(k.map((key, i) => [key, r[i].data ?? []])) as Data);
  }, [session]);
  useEffect(() => { muat(); }, [muat]);

  // Tarik data CRM & Sosmed Hub (Firebase) — otomatis kalau sebelumnya sudah pernah login (sesi Firebase tersimpan di browser).
  const [sinkronJalan, setSinkronJalan] = useState("");
  const [formLogin, setFormLogin] = useState("");
  const sinkron = useCallback(async (apa: "crm" | "sosmed" | "rekap", otomatis = false, kred?: { email: string; sandi: string }) => {
    setSinkronJalan(apa);
    try {
      const m = await import("./sinkron");
      const hasil = await (apa === "crm" ? m.sinkronCRM(otomatis, kred) : apa === "rekap" ? m.sinkronRekap(otomatis, kred) : m.sinkronSosmed(otomatis, kred));
      localStorage.setItem("sinkron-" + apa, "1");
      setFormLogin("");
      if (!otomatis) setPesan(hasil);
      await muat();
    } catch (e: any) {
      if (!otomatis) { setPesan("Gagal: " + e.message); if (/habis|salah/.test(e.message)) setFormLogin(apa); }
    } finally { setSinkronJalan(""); }
  }, [muat]);
  useEffect(() => {
    if (!session || peran !== "ceo") return;
    if (localStorage.getItem("sinkron-rekap")) sinkron("rekap", true);
    if (localStorage.getItem("sinkron-crm")) sinkron("crm", true);
    if (localStorage.getItem("sinkron-sosmed")) sinkron("sosmed", true);
  }, [session, peran, sinkron]);

  const bln = useMemo(() => bulanan(d.target, d.crm, d.keu), [d.target, d.crm, d.keu]);
  const targetGabung = useMemo(() => bln.filter(b => b.order != null || b.omzet != null).map(b => ({
    bulan: b.bulan, order_aktual: b.order, omzet_aktual: b.omzet,
    target_order: d.target.find(t => t.bulan === b.bulan)?.target_order ?? 100,
  })), [bln, d.target]);
  const o = useMemo(() => ringkasOrder(targetGabung), [targetGabung]);
  const k = useMemo(() => kampanyeTerbaru(d.kampanye), [d.kampanye]);
  const c = useMemo(() => ringkasKonten(d.ig), [d.ig]);
  const f = useMemo(() => ringkasFollowers(d.followers), [d.followers]);
  const l = useMemo(() => ringkasLead(d.lead), [d.lead]);
  const sinyal = useMemo(() => buatSinyal(o, k, c, l, f, bln).filter(x => !(d.kanal.length && x.judul.startsWith("Kanal asal lead"))), [o, k, c, l, f, bln, d.kanal]);
  useReveal(tab + bulanPilih, d);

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

  // Bulan terpilih + pembanding bulan sebelumnya.
  const pilih: Bulan | undefined = bln.find(b => b.bulan === bulanPilih);
  const idxP = bln.findIndex(b => b.bulan === bulanPilih);
  const sblm = idxP > 0 ? bln[idxP - 1] : undefined;
  const beda = (a?: number | null, b?: number | null) => (a != null && b ? ((a - b) / b) * 100 : null);
  const berjalan = bulanPilih === bulanIni();
  // 12 bulan yang berakhir di bulan terpilih (untuk grafik tren).
  const jendela = Array.from({ length: 12 }, (_, i) => {
    const t = new Date(bulanPilih + "T00:00:00"); t.setMonth(t.getMonth() - (11 - i));
    const iso = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-01`;
    return { iso, b: bln.find(x => x.bulan === iso) };
  });
  // Iklan per bulan (Meta Ads, per kampanye per bulan kalender).
  const iklanBulan = [...new Set(d.iklan.map(x => String(x.bulan)))];
  const biayaIklan = (iso: string) => { const xs = d.iklan.filter(x => x.bulan === iso); return xs.length ? xs.reduce((a, x) => a + Number(x.biaya || 0), 0) : null; };
  const ki = (() => {
    const xs = d.iklan.filter(x => x.bulan === bulanPilih);
    if (!xs.length) return bulanPilih === bulanIni() ? k : kampanyeTerbaru([]);
    const aktif = new Set(k.aktif.map(x => x.kampanye_id));
    const stamp = xs.map(x => String(x.diperbarui)).sort().slice(-1)[0];
    return kampanyeTerbaru(xs.map(x => ({
      ...x, id: x.kampanye_id + x.bulan, diambil_pada: stamp, periode: namaBulan(bulanPilih),
      status: bulanPilih === bulanIni() && aktif.has(x.kampanye_id) ? "Aktif" : bulanPilih === bulanIni() ? "Dijeda" : "Selesai",
      ctr: x.tayang ? ((Number(x.klik_link || 0) / Number(x.tayang)) * 100).toFixed(2).replace(".", ",") : "—",
    })));
  })();
  const iklanPerOrder = ki.biaya && pilih?.order ? ki.biaya / pilih.order : null;
  const pilihBulan = <PilihBulan bln={bln} pilih={bulanPilih} setPilih={setBulanPilih} tambah={iklanBulan} />;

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
        <span className="badge">{namaBulan(bulanPilih).toUpperCase()}{berjalan ? " · berjalan" : ""}</span>
        <h1><Pecah>Halo,</Pecah> <span className="aksen"><Pecah jeda={300}>CEO.</Pecah></span></h1>
        <p className="lead">{sinyal.filter(s => s.level === "merah").length
          ? `${sinyal.filter(s => s.level === "merah").length} hal butuh perhatianmu hari ini.`
          : "Tidak ada yang darurat. Fokus ke peluang di bawah."}</p>

        <Marquee isi={[
          `Target 100 order / bulan`, `Rp100 juta omzet`, `50K followers`,
          `Iklan ${namaBulan(bulanPilih)}: ${rpSingkat(ki.biaya)}`, ...ki.tujuan.map(t => `${t.label} ${rp(t.perHasil)}/${t.satuan}`),
          `${sinyal.length} sinyal hari ini`,
        ]} />

        {pilihBulan}
        <div className="grid g4" style={{ marginTop: 18 }}>
          <div className="tile">
            <small>Order {namaBulan(bulanPilih)}</small>
            <div className="big"><Hitung nilai={pilih?.order} /><span className="dari">/100</span></div>
            <div className={"sub " + ((beda(pilih?.order, sblm?.order) ?? 0) < 0 && !berjalan ? "warn" : "good")}>
              {pilih?.order == null ? "belum ada data" : berjalan && o.laju ? (o.laju.kurang ? `kurang ${o.laju.kurang} · butuh ${o.laju.perluPerHari.toFixed(1).replace(".", ",")}/hari` : "target tercapai")
                : `${pct(beda(pilih.order, sblm?.order), 0)} vs ${sblm ? labelBulan(sblm.bulan) : "—"}`}
            </div>
            <div className="sub">sumber: {pilih?.sumberOrder ?? "—"}</div>
            <div className="bar"><i style={{ width: Math.min(100, (pilih?.order ?? 0)) + "%" }} /></div>
          </div>
          <div className="tile">
            <small>Omzet {namaBulan(bulanPilih)}</small>
            <div className="big"><Hitung nilai={pilih?.omzet} format={rpSingkat} /></div>
            <div className="sub">{pilih?.omzet == null ? "belum ada rekap keuangan" : `${pct(beda(pilih.omzet, sblm?.omzet), 0)} vs ${sblm ? labelBulan(sblm.bulan) : "—"} · target Rp100 jt`}</div>
            {pilih?.laba != null && <div className="sub">{pilih.adaBeban ? "laba" : "sisa setelah fee"} {rpSingkat(pilih.laba)} · {Math.round((pilih.margin ?? 0) * 100)}%</div>}
            {!!pilih?.piutang && <div className="sub warn">piutang {rpSingkat(pilih.piutang)} · {pilih.belumLunas} order belum lunas</div>}
            <div className="bar"><i style={{ width: Math.min(100, ((pilih?.omzet ?? 0) / 1e8) * 100) + "%" }} /></div>
          </div>
          <div className="tile">
            <small>Lead CRM {namaBulan(bulanPilih)}</small>
            <div className="big"><Hitung nilai={pilih?.leads} format={n => num(Math.round(n))} /></div>
            <div className="sub">{pilih?.leads == null ? "belum ada data CRM" : `closing ${pilih.closing} · rate ${Math.round((pilih.konversi ?? 0) * 100)}%`}</div>
            <div className="sub">{pilih?.brand.map(x => `${x.nama.split(" ")[0]} ${x.leads}`).join(" · ")}</div>
          </div>
          <div className="tile">
            <small>Iklan Meta {namaBulan(bulanPilih)}</small>
            <div className="big"><Hitung nilai={ki.biaya} format={rpSingkat} /></div>
            <div className="sub">{ki.daftar.length ? `${ki.daftar.length} kampanye · ${ki.tujuan.map(t => `${t.label} ${Math.round(t.porsi * 100)}%`).join(" · ")}` : "tidak ada belanja iklan"}</div>
            {!!ki.daftar.length && <div className="sub">{ki.cpl ? `${rp(ki.cpl)}/lead · ` : ""}{iklanPerOrder ? `${rp(iklanPerOrder)} iklan per order` : ""}</div>}
            {!!ki.daftar.length && pilih?.omzet ? <div className="sub">{((ki.biaya / pilih.omzet) * 100).toFixed(1).replace(".", ",")}% dari omzet</div> : null}
          </div>
        </div>

        <div className="grid g2b" style={{ marginTop: 14 }}>
          <div className="tile"><small>Order 12 bulan · klik batang untuk pindah bulan</small>
            <Tren rapat data={jendela.map(j => ({ label: labelBulan(j.iso), kunci: j.iso, nilai: j.b?.order ?? null }))} target={100} aktif={bulanPilih} onPilih={setBulanPilih} />
          </div>
          <div className="tile"><small>Omzet 12 bulan (juta Rp)</small>
            <Tren rapat data={jendela.map(j => ({ label: labelBulan(j.iso), kunci: j.iso, nilai: j.b?.omzet != null ? Math.round(j.b.omzet / 1e6) : null }))} target={100} aktif={bulanPilih} onPilih={setBulanPilih} />
          </div>
        </div>

        {!!pilih?.rincian.length && (
          <div className="grid g2" style={{ marginTop: 14 }}>
            <div className="tile"><small>Omzet per layanan · {namaBulan(bulanPilih)}</small>
              <Batang data={pilih.rincian.slice(0, 8).map(r => ({ label: r.label, nilai: r.nilai, catatan: `${r.order}×` }))} format={rpSingkat} />
            </div>
            <div className="tile"><small>Order per layanan</small>
              <Donat data={[...pilih.rincian].sort((a, b) => b.order - a.order).slice(0, 6).map(r => ({ label: r.label, nilai: r.order }))} format={n => n + " order"} />
              <p className="sub" style={{ marginTop: 10 }}>Rata-rata nilai order {rp(pilih.omzet && pilih.order ? Math.round(pilih.omzet / pilih.order) : null)}</p>
            </div>
          </div>)}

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
            <small>Lead vs closing 12 bulan (CRM)</small>
            <Duo rapat data={jendela.map(j => ({ label: labelBulan(j.iso), a: j.b?.leads ?? 0, b: j.b?.closing ?? 0 }))} />
            {isCeo && (<>
              <small style={{ display: "block", marginTop: 18 }}>Koreksi order bulanan (kalau beda dari CRM)</small>
              <Form onSubmit={v => tulis("ceo_target", { bulan: v.bulan, target_order: 100, order_aktual: Number(v.order), omzet_aktual: v.omzet ? Number(v.omzet) : null, target_omzet: 100000000 }, true)}
                fields={[{ n: "bulan", type: "date", def: bulanIni() }, { n: "order", type: "number", p: "Order" }, { n: "omzet", type: "number", p: "Omzet Rp", opt: true }]} />
            </>)}
          </div>
        </div>

        {isCeo && (
          <div className="tile sumber" style={{ marginTop: 14 }}>
            <small>Sumber data</small>
            <div className="grid g3" style={{ marginTop: 14 }}>
              {[
                { k: "rekap", nama: "Rekap keuangan", ket: "rekap.pembimbingmu.com · order, omzet, fee, piutang", oto: false },
                { k: "crm", nama: "CRM Ananta", ket: "anantaacademycrm · order per sumber lead & paket", oto: false },
                { k: "sosmed", nama: "Sosmed Hub", ket: "sosmedpembimbingmu · followers & konten", oto: false },
              ].map(x => {
                const log = d.sinkron.find(y => y.sumber === x.k);
                const kapan = log?.terakhir ?? (x.k === "rekap" ? d.keu.map(y => y.diperbarui).sort().slice(-1)[0] : undefined);
                const pernah = !!log || !!localStorage.getItem("sinkron-" + x.k);
                return <div key={x.k}><b>{x.nama}</b><p className="sub">{x.ket}</p>
                  <p className="sub">{kapan ? `terakhir ${tglPendek(kapan)}${log?.jumlah ? ` · ${log.jumlah} data` : ""}` : "belum pernah ditarik"}</p>
                  {x.oto ? <p className="sub">ditarik oleh Claude · minta "tarik ulang rekap"</p> :
                    formLogin === x.k ? (
                      <form className="login-sumber" onSubmit={e => {
                        e.preventDefault(); const f = new FormData(e.currentTarget);
                        sinkron(x.k as "crm" | "sosmed" | "rekap", false, { email: String(f.get("email")), sandi: String(f.get("sandi")) });
                      }}>
                        <input name="email" type="email" required placeholder="email akun aplikasi" autoComplete="username" />
                        <input name="sandi" type="password" required placeholder="password" autoComplete="current-password" />
                        <div><button className="pill garis" disabled={!!sinkronJalan}>{sinkronJalan === x.k ? "Menarik..." : "Masuk & tarik"}</button>
                          <button type="button" className="pill" onClick={() => setFormLogin("")}>Batal</button></div>
                      </form>) :
                    <button className="pill garis" disabled={!!sinkronJalan} onClick={() => pernah ? sinkron(x.k as "crm" | "sosmed" | "rekap") : setFormLogin(x.k)}>
                      {sinkronJalan === x.k ? "Menarik..." : pernah ? "Tarik ulang" : "Hubungkan (email & password)"}</button>}
                </div>;
              })}
            </div>
          </div>)}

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
        {pilihBulan}
        <p className="sec">{namaBulan(bulanPilih)} · {ki.daftar.length} kampanye berbiaya · total {rp(ki.biaya)}{berjalan ? ` · ${ki.aktif.length} sedang tayang` : ""}{iklanPerOrder ? ` · ${rp(iklanPerOrder)} iklan per order` : ""} · data per {tglPendek(ki.diambil)}</p>
        <div className="tile" style={{ marginBottom: 14 }}><small>Belanja iklan 12 bulan (ribu Rp) · klik batang untuk pindah bulan</small>
          <Tren rapat data={jendela.map(j => { const b = biayaIklan(j.iso); return { label: labelBulan(j.iso), kunci: j.iso, nilai: b == null ? null : Math.round(b / 1000) }; })} aktif={bulanPilih} onPilih={setBulanPilih} format={n => num(n)} />
        </div>
        <div className="grid g3">
          {ki.tujuan.map(t => (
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
            {!ki.daftar.some(x => x.tujuan === "Lead" && x.hasil > 0) ? <p className="sub" style={{ marginTop: 14 }}>Bulan ini tidak ada kampanye Lead. Lihat biaya per chat / kunjungan di kartu atas.</p> :
            <Batang balik data={ki.daftar.filter(x => x.tujuan === "Lead" && x.hasil > 0).sort((a, b) => a.biaya_per_hasil - b.biaya_per_hasil)
              .map(x => ({ label: x.kampanye, nilai: Number(x.biaya_per_hasil), catatan: x.status === "Aktif" ? "● aktif" : "" }))} format={rpSingkat} />}
          </div>
          <div className="tile"><small>Ke mana uang iklan pergi</small>
            <Donat data={ki.tujuan.map(t => ({ label: t.label, nilai: t.biaya }))} format={rpSingkat} />
          </div>
        </div>
        <div className="tile" style={{ marginTop: 14 }}><table><thead><tr><th>Kampanye</th><th>Tujuan</th><th>Status</th><th>Biaya</th><th>Hasil</th><th>Per hasil</th><th>vs rata² tujuan</th><th>CTR</th></tr></thead><tbody>
          {ki.daftar.map(x => {
            const r = ki.rataTujuan[x.tujuan];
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
        <h2>Lead & closing</h2>
        <p className="sec">Dari CRM (Rekap Leads & Closing Admin) · {namaBulan(bulanPilih)}</p>
        {pilihBulan}
        {pilih?.leads != null ? (<>
          <div className="grid g3" style={{ marginTop: 18 }}>
            <div className="tile"><small>Lead masuk</small><div className="big"><Hitung nilai={pilih.leads} /></div>
              <div className="sub">{pct(beda(pilih.leads, sblm?.leads), 0)} vs {sblm ? labelBulan(sblm.bulan) : "—"} · {(pilih.leads / Math.max(1, pilih.hari.length)).toFixed(1).replace(".", ",")}/hari aktif</div></div>
            <div className="tile"><small>Closing</small><div className="big"><Hitung nilai={pilih.closing} /></div>
              <div className="sub">{pct(beda(pilih.closing, sblm?.closing), 0)} vs {sblm ? labelBulan(sblm.bulan) : "—"}</div></div>
            <div className="tile"><small>Closing rate</small><div className="big"><Hitung nilai={(pilih.konversi ?? 0) * 100} format={n => Math.round(n) + "%"} /></div>
              <div className="sub">{sblm?.konversi != null ? `${labelBulan(sblm.bulan)} ${Math.round(sblm.konversi * 100)}%` : "—"}</div></div>
          </div>
          <div className="grid g2" style={{ marginTop: 14 }}>
            <div className="tile"><small>Harian {namaBulan(bulanPilih)}</small>
              <Duo rapat data={pilih.hari.map(h => ({ label: h.tanggal.slice(8), a: h.leads, b: h.closing }))} />
            </div>
            <div className="tile"><small>Per brand</small>
              <table><thead><tr><th>Brand</th><th>Lead</th><th>Closing</th><th>Rate</th></tr></thead><tbody>
                {pilih.brand.map(x => <tr key={x.nama}><td>{x.nama}</td><td>{x.leads}</td><td>{x.closing}</td>
                  <td className={x.leads && x.closing / x.leads >= (pilih.konversi ?? 0) ? "good" : "warn"}>{x.leads ? Math.round(x.closing / x.leads * 100) + "%" : "—"}</td></tr>)}
              </tbody></table>
              <div style={{ marginTop: 16 }}><Donat data={pilih.brand.map(x => ({ label: x.nama, nilai: x.closing }))} format={n => n + " closing"} /></div>
            </div>
          </div>
        </>) : <Kosong>Belum ada data CRM untuk {namaBulan(bulanPilih)}. Rekap admin tersedia mulai September 2026.</Kosong>}

        <h2>Order per kanal</h2>
        <p className="sec">Dari CRM Ananta (sumber lead tiap order) · {namaBulan(bulanPilih)}</p>
        {(() => {
          const xs = d.kanal.filter(x => x.bulan === bulanPilih);
          if (!xs.length) return <Kosong>{d.kanal.length ? `Tidak ada order CRM di ${namaBulan(bulanPilih)}.` : "Belum terhubung. Klik \"Hubungkan\" di kartu Sumber data (tab Ringkasan) untuk menarik sumber lead dari CRM Ananta."}</Kosong>;
          const jum = (key: string) => Object.entries(xs.reduce((a: Record<string, number>, x) => ({ ...a, [x[key]]: (a[x[key]] ?? 0) + x.jumlah }), {})).map(([label, nilai]) => ({ label, nilai: nilai as number })).sort((a, b) => b.nilai - a.nilai);
          return <div className="grid g2">
            <div className="tile"><small>Order per sumber lead</small><Batang data={jum("sumber")} format={n => n + " order"} /></div>
            <div className="tile"><small>Paket yang dibeli</small><Donat data={jum("paket").slice(0, 6)} format={n => n + " order"} /></div>
          </div>;
        })()}

        <h2>Catat manual</h2><p className="sec">Untuk lead di luar CRM Ananta (mis. Pembimbingmu), catat kanal asalnya di sini.</p>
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
