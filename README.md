# Pembimbingmu · Ruang CEO

Dashboard CEO (React + Vite + Supabase). Login lewat Supabase Auth, data di project `ceo-dashboard`.
Akses per peran (ceo, admin, sosmed) dijaga oleh RLS di database, bukan oleh tampilan.

## Jalankan lokal
    npm install
    npm run dev

## Deploy (gratis)
- Firebase Hosting: `npm run build`, lalu `firebase deploy --only hosting` (folder `dist`, sudah diatur di `firebase.json`).
- Atau Cloudflare Pages: build command `npm run build`, output `dist`.

Kunci Supabase di `src/supabase.ts` adalah kunci publishable (publik). Jangan pernah menaruh service role key di repo ini.
