// Semua perhitungan dashboard ada di sini, supaya tampilan hanya menampilkan.
export type Row = Record<string, any>;

export const rp = (n: number | null | undefined) =>
  n == null || isNaN(Number(n)) ? "—" : "Rp" + Math.round(Number(n)).toLocaleString("id-ID");
export const rpSingkat = (n: number | null | undefined) => {
  if (n == null) return "—";
  const v = Number(n);
  if (v >= 1e9) return "Rp" + (v / 1e9).toFixed(1).replace(".", ",") + " M";
  if (v >= 1e6) return "Rp" + (v / 1e6).toFixed(1).replace(".", ",") + " jt";
  if (v >= 1e3) return "Rp" + (v / 1e3).toFixed(1).replace(".", ",") + " rb";
  return rp(v);
};
export const num = (n: number | null | undefined) => (n == null ? "—" : Number(n).toLocaleString("id-ID"));
export const pct = (n: number | null | undefined, d = 1) =>
  n == null || !isFinite(n) ? "—" : (n > 0 ? "+" : "") + n.toFixed(d).replace(".", ",") + "%";
export const namaBulan = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString("id-ID", { month: "long", year: "numeric" });
export const tglPendek = (iso?: string | null) =>
  iso ? new Date(iso.length === 10 ? iso + "T00:00:00" : iso).toLocaleDateString("id-ID", { day: "numeric", month: "short" }) : "—";
export const bulanIni = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
};
export const hariIni = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const median = (xs: number[]) => {
  const s = xs.filter(x => x != null && isFinite(x)).sort((a, b) => a - b);
  if (!s.length) return 0;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/* ---------- ORDER ---------- */
export function ringkasOrder(target: Row[]) {
  const urut = [...target].sort((a, b) => a.bulan.localeCompare(b.bulan));
  const kini = urut.find(t => t.bulan === bulanIni()) ?? null;
  const terakhir = urut.filter(t => t.order_aktual != null).slice(-1)[0] ?? null;
  const idx = terakhir ? urut.indexOf(terakhir) : -1;
  const sebelum = idx > 0 ? urut[idx - 1] : null;
  const perubahan = terakhir && sebelum?.order_aktual ? ((terakhir.order_aktual - sebelum.order_aktual) / sebelum.order_aktual) * 100 : null;

  // Laju bulan berjalan: berapa order per hari yang masih dibutuhkan.
  let laju: null | { sisaHari: number; perluPerHari: number; kurang: number } = null;
  if (kini && kini.order_aktual != null) {
    const d = new Date();
    const akhir = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    const sisaHari = Math.max(1, akhir - d.getDate() + 1);
    const kurang = Math.max(0, (kini.target_order ?? 100) - kini.order_aktual);
    laju = { sisaHari, kurang, perluPerHari: kurang / sisaHari };
  }
  return { urut, kini, terakhir, sebelum, perubahan, laju };
}

/* ---------- IKLAN: hanya batch snapshot TERBARU, dipisah per tujuan ---------- */
const SATUAN: Record<string, string> = { Lead: "lead", Traffic: "kunjungan", "Chat WA": "chat" };
export function satuanHasil(tujuan: string) { return SATUAN[tujuan] ?? "hasil"; }
export function kampanyeTerbaru(snap: Row[]) {
  const diambil = snap.map(k => String(k.diambil_pada)).sort().slice(-1)[0] ?? null;
  // Satu tarikan = semua baris yang diambil dalam 10 menit dari tarikan terakhir.
  const batas = diambil ? new Date(diambil).getTime() - 10 * 60 * 1000 : 0;
  const peta = new Map<string, Row>();
  for (const s of snap) {
    if (new Date(s.diambil_pada).getTime() < batas) continue;
    const k = s.kampanye_id || s.kampanye;
    const ada = peta.get(k);
    if (!ada || String(s.diambil_pada) > String(ada.diambil_pada)) peta.set(k, s);
  }
  const daftar = [...peta.values()].filter(k => Number(k.biaya) > 0).sort((a, b) => Number(b.biaya) - Number(a.biaya));
  const periode = daftar[0]?.periode ?? null;
  const biaya = daftar.reduce((a, k) => a + Number(k.biaya || 0), 0);
  const jum = (xs: Row[], f: string) => xs.reduce((a, k) => a + Number(k[f] || 0), 0);
  const tujuan = [...new Set(daftar.map(k => k.tujuan || "Lainnya"))].map(t => {
    const xs = daftar.filter(k => (k.tujuan || "Lainnya") === t);
    const b = jum(xs, "biaya"), h = jum(xs, "hasil");
    return { label: t, satuan: satuanHasil(t), jumlah: xs.length, aktif: xs.filter(k => k.status === "Aktif").length,
      biaya: b, hasil: h, perHasil: h ? b / h : null, klik: jum(xs, "klik_link") || jum(xs, "klik"), porsi: biaya ? b / biaya : 0 };
  }).sort((a, b) => b.biaya - a.biaya);
  const leadK = daftar.filter(k => k.tujuan === "Lead");
  const biayaLead = jum(leadK, "biaya");
  const lead = jum(leadK, "hasil");
  const cpl = lead ? biayaLead / lead : null;
  const berlead = leadK.filter(k => k.hasil > 0);
  const termurah = [...berlead].sort((a, b) => a.biaya_per_hasil - b.biaya_per_hasil)[0] ?? null;
  const termahal = [...berlead].sort((a, b) => b.biaya_per_hasil - a.biaya_per_hasil)[0] ?? null;
  const aktif = daftar.filter(k => k.status === "Aktif");
  // Kampanye lead yang dijeda padahal lebih murah dari rata-rata: kandidat dihidupkan lagi.
  const jedaMurah = berlead.filter(k => k.status !== "Aktif" && cpl && k.biaya_per_hasil < cpl);
  // Kampanye lead yang sudah keluar uang tapi 0 lead.
  const bocor = leadK.filter(k => !k.hasil && Number(k.biaya) >= 50000);
  // Rata-rata per hasil untuk tiap tujuan, untuk kolom "vs rata²".
  const rataTujuan = Object.fromEntries(tujuan.map(t => [t.label, t.perHasil]));
  return { daftar, biaya, biayaLead, lead, cpl, termurah, termahal, aktif, diambil, jedaMurah, bocor, tujuan, periode, rataTujuan };
}

/* ---------- KONTEN ---------- */
export function ringkasKonten(ig: Row[]) {
  const adaViews = ig.some(p => p.views != null && p.views > 0);
  const metrik = adaViews ? "views" : "likes";
  const nilai = (p: Row) => Number(p[metrik] ?? 0);
  const med = median(ig.map(nilai));
  const beri: Row[] = ig.map((p): Row => ({
    ...p,
    skor: nilai(p),
    kali: med ? nilai(p) / med : 0,
    alasan: alasanKonten(p, med, metrik),
  }));
  const urut = [...beri].sort((a, b) => b.skor - a.skor);
  const winning = urut.filter(p => p.kali >= 1.3).slice(0, 5);
  const worst = [...urut].reverse().filter(p => p.kali < 0.7).slice(0, 5);
  const tipe = ["Edukasi", "Promo", "Internal"].map(t => {
    const x = ig.filter(p => p.tipe === t);
    return { label: t, jumlah: x.length, rata: avg(x.map(nilai)) };
  }).filter(t => t.jumlah);
  const platform = Object.entries(
    ig.reduce<Record<string, number>>((a, p) => { const k = p.platform || "instagram"; a[k] = (a[k] ?? 0) + (adaViews ? nilai(p) : 1); return a; }, {})
  ).map(([label, nilai]) => ({ label, nilai }));
  const porsiPromo = ig.length ? ig.filter(p => p.tipe === "Promo").length / ig.length : 0;
  return { metrik, med, winning, worst, tipe, platform, urut, porsiPromo, adaViews };
}
function alasanKonten(p: Row, med: number, metrik: string) {
  const r: string[] = [];
  const v = Number(p[metrik] ?? 0);
  if (med) r.push(`${(v / med).toFixed(1).replace(".", ",")}× median ${metrik}`);
  if (p.view_rate != null) r.push(`hook ${Math.round(p.view_rate)}% lewat 3 detik`);
  if (p.skip_rate != null && p.skip_rate > 50) r.push(`skip ${Math.round(p.skip_rate)}% di 3 detik awal`);
  if (p.retensi != null) r.push(`retensi ${Math.round(p.retensi)}%`);
  if (p.saves) r.push(`${p.saves} simpan`);
  return r.join(" · ");
}

/* ---------- FOLLOWERS ---------- */
export function ringkasFollowers(log: Row[]) {
  const peta = new Map<string, Row>();
  for (const f of log) {
    const k = f.akun + "|" + f.platform;
    const ada = peta.get(k);
    if (!ada || f.tanggal > ada.tanggal) peta.set(k, f);
  }
  const akun: Row[] = [...peta.values()].map((f): Row => {
    const lama = log.filter(x => x.akun === f.akun && x.platform === f.platform && x.tanggal < f.tanggal)
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal))[0];
    return { ...f, naik: lama ? f.followers - lama.followers : null };
  }).sort((a, b) => b.followers - a.followers);
  const total = akun.reduce((a, f) => a + f.followers, 0);
  return { akun, total: akun.length ? total : null };
}

/* ---------- LEAD ---------- */
export function ringkasLead(lead: Row[]) {
  const peta: Record<string, { lead: number; closing: number; nilai: number }> = {};
  for (const l of lead) {
    const s = (peta[l.sumber] ??= { lead: 0, closing: 0, nilai: 0 });
    s.lead++;
    if (l.status === "Closing") { s.closing++; s.nilai += Number(l.nilai || 0); }
  }
  const sumber = Object.entries(peta).map(([label, v]) => ({ label, ...v, rasio: v.lead ? v.closing / v.lead : 0 }))
    .sort((a, b) => b.lead - a.lead);
  return { sumber, total: lead.length };
}

/* ---------- SINYAL OTOMATIS untuk CEO ---------- */
export type Sinyal = { level: "merah" | "kuning" | "hijau"; judul: string; isi: string; tab?: string };
export function buatSinyal(o: ReturnType<typeof ringkasOrder>, k: ReturnType<typeof kampanyeTerbaru>,
  c: ReturnType<typeof ringkasKonten>, l: ReturnType<typeof ringkasLead>, f: ReturnType<typeof ringkasFollowers>): Sinyal[] {
  const s: Sinyal[] = [];
  if (!o.kini) s.push({ level: "merah", judul: `Order ${namaBulan(bulanIni())} belum dicatat`, isi: "Tanpa angka bulan berjalan, target 100 order tidak bisa dipantau. Isi di form order di bawah.", tab: "Ringkasan" });
  else if (o.laju && o.laju.kurang > 0) s.push({ level: o.laju.perluPerHari > 4 ? "merah" : "kuning", judul: `Butuh ${o.laju.perluPerHari.toFixed(1).replace(".", ",")} order/hari`, isi: `Kurang ${o.laju.kurang} order lagi dalam ${o.laju.sisaHari} hari untuk tembus target.` });
  if (o.perubahan != null && o.perubahan < -5) s.push({ level: "kuning", judul: `Order ${namaBulan(o.terakhir!.bulan)} turun ${Math.abs(o.perubahan).toFixed(0)}%`, isi: `${o.terakhir!.order_aktual} order, sebelumnya ${o.sebelum!.order_aktual}. Cek apakah lead turun atau closing yang turun.` });
  if (k.jedaMurah.length) s.push({ level: "hijau", judul: "Kampanye murah sedang dijeda", isi: `${k.jedaMurah.map(x => `${x.kampanye} (${rp(x.biaya_per_hasil)}/lead)`).slice(0, 2).join(", ")} lebih murah dari rata-rata ${rp(k.cpl)}. Pertimbangkan dihidupkan lagi.`, tab: "Iklan" });
  if (k.bocor.length) s.push({ level: "merah", judul: "Iklan lead keluar uang tanpa lead", isi: `${k.bocor.map(x => `${x.kampanye} (${rp(x.biaya)})`).slice(0, 2).join(", ")}: 0 lead tercatat pixel. Cek form/pixel di landing page atau matikan.`, tab: "Iklan" });
  const tr = k.tujuan.find(t => t.label === "Traffic"), ld = k.tujuan.find(t => t.label === "Lead");
  if (tr && tr.aktif && (!ld || !ld.aktif || tr.biaya > ld.biaya)) s.push({ level: "kuning", judul: `${Math.round(tr.porsi * 100)}% anggaran iklan ke Traffic`, isi: `${rp(tr.biaya)} untuk ${num(tr.hasil)} kunjungan profil (${rp(tr.perHasil)}/kunjungan). Kunjungan bukan lead: pastikan bio/link WA jelas, lalu bandingkan order masuk dengan periode iklan lead.`, tab: "Iklan" });
  if (k.termurah && k.termahal && k.termahal.biaya_per_hasil > k.termurah.biaya_per_hasil * 2) s.push({ level: "kuning", judul: "Selisih biaya per lead besar", isi: `Termahal ${rp(k.termahal.biaya_per_hasil)} (${k.termahal.kampanye}) vs termurah ${rp(k.termurah.biaya_per_hasil)}. Pindahkan anggaran ke pola yang murah.`, tab: "Iklan" });
  const edu = c.tipe.find(t => t.label === "Edukasi"), promo = c.tipe.find(t => t.label === "Promo");
  if (edu && promo && edu.rata > promo.rata * 1.5) s.push({ level: "hijau", judul: `Edukasi ${(edu.rata / promo.rata).toFixed(1).replace(".", ",")}× lebih kuat dari promo`, isi: `Rata-rata ${Math.round(edu.rata)} vs ${Math.round(promo.rata)} ${c.metrik}. Promo sebaiknya ditempel di konten edukasi, bukan berdiri sendiri.`, tab: "Konten" });
  if (c.winning[0]) s.push({ level: "hijau", judul: "Ulangi pola konten terbaik", isi: `"${String(c.winning[0].ringkasan).slice(0, 60)}" ${c.winning[0].kali.toFixed(1).replace(".", ",")}× median. Buat 2 variasi minggu ini.`, tab: "Konten" });
  if (!l.total) s.push({ level: "merah", judul: "Sumber lead belum dicatat", isi: "Klaim TikTok mendatangkan lead belum bisa dibuktikan. Minta admin mencatat sumber tiap chat masuk.", tab: "Lead" });
  else { const top = l.sumber[0]; s.push({ level: "hijau", judul: `Lead terbanyak dari ${top.label}`, isi: `${top.lead} lead, closing ${Math.round(top.rasio * 100)}%.`, tab: "Lead" }); }
  if (f.total == null) s.push({ level: "kuning", judul: "Followers belum tercatat", isi: "Target 50 ribu belum bisa dipantau. Data Metricool akan mengisi otomatis setelah sinkron.", tab: "Konten" });
  const urutan = { merah: 0, kuning: 1, hijau: 2 };
  return s.sort((a, b) => urutan[a.level] - urutan[b.level]);
}
