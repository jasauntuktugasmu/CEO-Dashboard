import { createClient } from "@supabase/supabase-js";

// Kunci "publishable" memang dirancang publik. Keamanan data dijaga oleh RLS di database.
const url = import.meta.env.VITE_SUPABASE_URL ?? "https://qkgdfcswetabgympewzl.supabase.co";
const key = import.meta.env.VITE_SUPABASE_KEY ?? "sb_publishable_Vr2PYoaLHLBw6ik2dPiZXA_M24MpbOG";

export const supabase = createClient(url, key);
