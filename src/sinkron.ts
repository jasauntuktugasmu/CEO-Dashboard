// Menarik data dari aplikasi AI Studio (Firebase) lewat login Google milik CEO sendiri.
// Konfigurasi web Firebase ini publik (sama seperti yang dimuat aplikasi aslinya); aksesnya tetap dijaga aturan Firestore.
import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup } from "firebase/auth";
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

async function masuk(nama: string, c: typeof CRM, otomatis: boolean) {
  const app: FirebaseApp = getApps().find(a => a.name === nama) ?? initializeApp({ apiKey: c.apiKey, authDomain: c.authDomain, projectId: c.projectId, appId: c.appId }, nama);
  const auth = getAuth(app);
  await auth.authStateReady();
  if (!auth.currentUser) {
    if (otomatis) throw new Error("belum-login");
    await signInWithPopup(auth, new GoogleAuthProvider());
  }
  return getFirestore(app, c.db);
}

function pesanError(e: any) {
  const k = String(e?.code || e?.message || e);
  if (k.includes("unauthorized-domain")) return "Domain dashboard belum diizinkan di Firebase (Authentication → Settings → Authorized domains → tambah jasauntuktugasmu.github.io).";
  if (k.includes("permission-denied") || k.includes("insufficient")) return "Akun Google ini tidak punya izin baca di aplikasi itu. Masuk pakai akun yang sama dengan yang dipakai di aplikasinya.";
  if (k.includes("popup")) return "Jendela login tertutup/terblokir. Izinkan pop-up lalu coba lagi.";
  return k;
}

/** CRM Ananta: hitung order per bulan per sumber lead & paket (tanpa data pribadi). */
export async function sinkronCRM(otomatis = false): Promise<string> {
  try {
    const db = await masuk("crm", CRM, otomatis);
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
export async function sinkronSosmed(otomatis = false): Promise<string> {
  try {
    const db = await masuk("sosmed", SOSMED, otomatis);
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
