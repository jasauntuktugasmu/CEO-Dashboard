// Menarik data dari aplikasi AI Studio (Firebase) lewat akun (email + password) yang CEO buat di Firebase aplikasinya.
// Password hanya dikirim ke Firebase; yang disimpan browser hanya sesi login Firebase.
// Konfigurasi web Firebase ini publik (sama seperti yang dimuat aplikasi aslinya); aksesnya tetap dijaga aturan Firestore.
import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { getFirestore, collection, getDocs } from "firebase/firestore";
import { supabase } from "./supabase";

const CRM = {
  apiKey: "AIzaSyBu38p1N9luMApfFt71bNVJNZ_jlF3dCJk", authDomain: "ananta-academy-crm.firebaseapp.com", projectId: "ananta-academy-crm",
  appId: "1:1063885415269:web:13468212e8e677925af78c", db: "ai-studio-anantaacademycrm-fa9cf8a7-3ed7-40cf-ac88-6ad14cdf0b39",
};
const SOSMED = {
  apiKey: "AIzaSyDzJ_uLLYsLVyK4gpcew_PNSTwPNgJqNEw", authDomain: "jasauntuktugasmu.firebaseapp.com", projectId: "jasauntuktugasmu",
  appId: "1:396571340918:web:d055e971a82892cabe2f57", db: "ai-studio-e6e04f2e-aaeb-435e-91b8-73690ede6244",
};
const AKUN: Record<string, { akun: string; platform: string }> = {
  "ig-pembimbingmu": { akun: "pembimbingmu.co", platform: "instagram" },
  "ig-ananta": { akun: "anantaacademy", platform: "instagram" },
  "ig-yaya": { akun: "yayaputra", platform: "instagram" },
  "tt-pembimbingmu": { akun: "pembimbingmu", platform: "tiktok" },
  "tt-yaya": { akun: "yayaputra", platform: "tiktok" },
};

export type Kred = { email: string; sandi: string };

async function masuk(nama: string, c: typeof CRM, otomatis: boolean, kred?: Kred) {
  const app: FirebaseApp = getApps().find(a => a.name === nama) ?? initializeApp({ apiKey: c.apiKey, authDomain: c.authDomain, projectId: c.projectId, appId: c.appId }, nama);
  const auth = getAuth(app);
  await auth.authStateReady();
  if (kred) {
    if (auth.currentUser) await signOut(auth);
    await signInWithEmailAndPassword(auth, kred.email.trim(), kred.sandi);
  } else if (!auth.currentUser) {
    throw new Error(otomatis ? "belum-login" : "perlu-login");
  }
  return getFirestore(app, c.db);
}

function pesanError(e: any) {
  const k = String(e?.code || e?.message || e);
  if (k.includes("invalid-credential") || k.includes("wrong-password") || k.includes("user-not-found") || k.includes("invalid-email")) return "Email atau password salah. Pakai akun yang sama dengan untuk login di aplikasinya.";
  if (k.includes("too-many-requests")) return "Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.";
  if (k.includes("operation-not-allowed")) return "Login email/password belum aktif di Firebase aplikasi itu.";
  if (k.includes("perlu-login")) return "Sesi login habis. Masukkan email & password lagi.";
  if (k.includes("permission-denied") || k.includes("insufficient")) return "Akun ini tidak punya izin baca di aplikasi itu.";
  return k;
}

/** CRM Ananta: hitung order per bulan per sumber lead & paket (tanpa data pribadi). */
export async function sinkronCRM(otomatis = false, kred?: Kred): Promise<string> {
  try {
    const db = await masuk("crm", CRM, otomatis, kred);
    const snap = await getDocs(collection(db, "orders"));
    const peta = new Map<string, number>();
    snap.forEach(d => {
      const t: any = d.data();
      const tgl = String(t.tanggal_masuk || t.created_at || "").slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(tgl)) return;
      const sumber = String(t.sumber_lead || t.lead_source || "Tidak diisi");
      const paket = String(t.paket || t.package_type || "-");
      const k = `${tgl}-01|${sumber}|${paket}`;
      peta.set(k, (peta.get(k) ?? 0) + 1);
    });
    const baris = [...peta.entries()].map(([k, jumlah]) => { const [bulan, sumber, paket] = k.split("|"); return { bulan, sumber, paket, jumlah, diperbarui: new Date().toISOString() }; });
    if (baris.length) { const r = await supabase.from("crm_order_sumber").upsert(baris); if (r.error) throw r.error; }
    await supabase.from("sinkron_log").upsert({ sumber: "crm", terakhir: new Date().toISOString(), jumlah: snap.size });
    return `CRM: ${snap.size} order terbaca ✓`;
  } catch (e) { throw new Error(pesanError(e)); }
}

/** Sosmed Hub: followers per akun per tanggal + metrik konten. */
export async function sinkronSosmed(otomatis = false, kred?: Kred): Promise<string> {
  try {
    const db = await masuk("sosmed", SOSMED, otomatis, kred);
    const snap = await getDocs(collection(db, "entries"));
    const fol: any[] = [], kon: any[] = [];
    snap.forEach(d => {
      const t: any = d.data();
      if (t.isDemo) return;
      const a = AKUN[String(t.accountId)] ?? { akun: String(t.accountId), platform: String(t.accountId).startsWith("tt") ? "tiktok" : "instagram" };
      const tanggal = String(t.date || "").slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) return;
      if (t.kind === "content") kon.push({
        media_id: "hub-" + d.id, akun: a.akun, platform: a.platform, tanggal, ringkasan: String(t.title || "").slice(0, 200), format: t.format || null,
        views: Number(t.views || 0), reach: Number(t.reach || 0), likes: Number(t.likes || 0), komentar: Number(t.comments || 0),
        shares: Number(t.shares || 0), saves: Number(t.saves || 0), skip_rate: typeof t.skipRate === "number" ? t.skipRate : null, diperbarui_pada: new Date().toISOString(),
      });
      else if (Number(t.followers) > 0) fol.push({ akun: a.akun, platform: a.platform, tanggal, followers: Number(t.followers) });
    });
    // satu baris per akun+tanggal (ambil yang terakhir)
    const unik = [...new Map(fol.map(f => [`${f.akun}|${f.platform}|${f.tanggal}`, f])).values()];
    if (unik.length) { const r = await supabase.from("follower_log").upsert(unik, { onConflict: "akun,platform,tanggal" }); if (r.error) throw r.error; }
    if (kon.length) { const r = await supabase.from("ig_postingan").upsert(kon); if (r.error) throw r.error; }
    await supabase.from("sinkron_log").upsert({ sumber: "sosmed", terakhir: new Date().toISOString(), jumlah: snap.size });
    return `Sosmed Hub: ${unik.length} data followers, ${kon.length} konten ✓`;
  } catch (e) { throw new Error(pesanError(e)); }
}

// ── Rekap keuangan (rekap.pembimbingmu.com, Supabase milik aplikasi rekap) ──
// Kunci "anon" di bawah adalah kunci publik yang memang dimuat aplikasi rekap di browser.
const REKAP_URL = "https://rekap.pembimbingmu.com/iwrkxcrte";
const REKAP_ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzY2NTA5MjAwLCJleHAiOjE5MjQyNzU2MDB9.cqDb83fDDyhIxgfuE4h92vNTSFUUU-e9l4M-G3QyqvY";
let rekapKlien: any = null;

function kelompok(t: string | null): string {
  t = (t || "lainnya").trim().toLowerCase();
  if (/jurnal|artikel|paper|papper|manuscript/.test(t)) return "jurnal";
  if (t.includes("sidang")) return "sidang";
  if (/satuan|sesi|pertemuan/.test(t)) return "satuan";
  if (t.startsWith("bab") || t.includes("sub bab")) return "per_bab";
  if (/tugas|makalah|ppt|praktikum/.test(t)) return "tugas";
  if (/revisi|rapi|plagiasi|parafrase|ai detector/.test(t)) return "revisi";
  if (t.startsWith("paket_")) return t.slice(6);
  return "lainnya";
}

async function ambilSemua(k: any, tabel: string, kolom: string) {
  const out: any[] = [];
  for (let i = 0; ; i += 1000) {
    const r = await k.from(tabel).select(kolom).range(i, i + 999);
    if (r.error) throw r.error;
    out.push(...r.data);
    if (r.data.length < 1000) return out;
  }
}

/** Rekap keuangan: omzet, fee, DP, piutang, rincian layanan per bulan (tanpa nama pelanggan). */
export async function sinkronRekap(otomatis = false, kred?: Kred): Promise<string> {
  try {
    const { createClient } = await import("@supabase/supabase-js");
    rekapKlien ??= createClient(REKAP_URL, REKAP_ANON, { auth: { storageKey: "rekap-auth", persistSession: true, autoRefreshToken: true } });
    const k = rekapKlien;
    if (kred) {
      const r = await k.auth.signInWithPassword({ email: kred.email.trim(), password: kred.sandi });
      if (r.error) throw new Error(/invalid/i.test(r.error.message) ? "invalid-credential" : r.error.message);
    } else {
      const s = await k.auth.getSession();
      if (!s.data.session) throw new Error(otomatis ? "belum-login" : "perlu-login");
    }
    const mo = await ambilSemua(k, "mitra_orders", "tanggal_start,created_at,type_order,total_pembayaran,fee_freelance,total_dp,kekurangan,status_pelunasan");
    const ff = await ambilSemua(k, "franchise_finances", "tanggal_closing_order,total_payment_cust");
    type Agr = { n: number; omzet: number; fee: number; dp: number; piutang: number; belum: number; tipe: Record<string, [number, number]>; fn: number; fo: number };
    const agg = new Map<string, Agr>();
    const ambil = (m: string) => { let a = agg.get(m); if (!a) agg.set(m, a = { n: 0, omzet: 0, fee: 0, dp: 0, piutang: 0, belum: 0, tipe: {}, fn: 0, fo: 0 }); return a; };
    for (const r of mo) {
      const m = String(r.tanggal_start || r.created_at || "").slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(m)) continue;
      const a = ambil(m), bayar = Number(r.total_pembayaran || 0);
      a.n++; a.omzet += bayar; a.fee += Number(r.fee_freelance || 0); a.dp += Number(r.total_dp || 0);
      if (r.status_pelunasan === "belum_lunas") { a.piutang += Number(r.kekurangan || 0); a.belum++; }
      const t = (a.tipe[kelompok(r.type_order)] ??= [0, 0]); t[0]++; t[1] += bayar;
    }
    for (const r of ff) {
      const m = String(r.tanggal_closing_order || "").slice(0, 7);
      if (!agg.has(m)) continue;
      const a = ambil(m); a.fn++; a.fo += Number(r.total_payment_cust || 0);
    }
    const kini = new Date().toISOString();
    const baris = [...agg.entries()].map(([m, a]) => ({
      bulan: m + "-01", omzet_order: a.omzet, fee_freelance: a.fee, jumlah_order: a.n, dp_masuk: a.dp, piutang: a.piutang,
      order_belum_lunas: a.belum, order_franchise: a.fn, omzet_franchise: a.fo, sumber: "rekap.pembimbingmu.com", diperbarui: kini,
      rincian: Object.fromEntries(Object.entries(a.tipe).sort((x, y) => y[1][1] - x[1][1]).map(([l, v]) => [l, [v[0], Math.round(v[1] / 1000)]])),
    }));
    if (baris.length) { const r = await supabase.from("keuangan_bulanan").upsert(baris, { onConflict: "bulan" }); if (r.error) throw r.error; }
    await supabase.from("sinkron_log").upsert({ sumber: "rekap", terakhir: kini, jumlah: mo.length });
    return `Rekap: ${mo.length} order, ${baris.length} bulan diperbarui ✓`;
  } catch (e) { throw new Error(pesanError(e)); }
}
