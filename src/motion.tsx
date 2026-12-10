// Gerak halaman: hitung naik, muncul saat di-scroll, kursor, bilah progres, teks berjalan.
import { useEffect, useRef, useState, type ReactNode } from "react";

const ease = (t: number) => 1 - Math.pow(1 - t, 4);

/** Angka yang menghitung naik dari 0 saat pertama terlihat di layar. */
export function Hitung({ nilai, format = (n: number) => String(Math.round(n)), durasi = 1400 }:
  { nilai: number | null | undefined; format?: (n: number) => string; durasi?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [v, setV] = useState(0);
  useEffect(() => {
    if (nilai == null) return;
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const mulai = () => {
      const t0 = performance.now();
      const step = (t: number) => {
        const p = Math.min(1, (t - t0) / durasi);
        setV(nilai * ease(p));
        if (p < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { mulai(); io.disconnect(); } }, { threshold: 0.3 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [nilai, durasi]);
  return <span ref={ref} className="hitung">{nilai == null ? "—" : format(v)}</span>;
}

/** Elemen di dalam <main> muncul bertahap saat masuk layar (seperti situs Lusion/ORYZO). */
export function useReveal(a: unknown, b: unknown) {
  useEffect(() => {
    const pilih = "main h2, main .sec, main .tile, main .sg, main .post, main tbody tr, main .dec, main .marquee";
    const els = Array.from(document.querySelectorAll<HTMLElement>(pilih));
    const io = new IntersectionObserver(entries => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const el = e.target as HTMLElement;
        el.classList.add("in");
        io.unobserve(el);
        // Setelah muncul, hapus jeda supaya efek hover terasa langsung.
        setTimeout(() => el.style.removeProperty("--d"), 1800);
      }
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    els.forEach(el => {
      if (el.dataset.rv) return;
      el.dataset.rv = "1";
      // Jeda bertingkat untuk saudara dalam satu baris grid.
      const sib = el.parentElement ? Array.from(el.parentElement.children).indexOf(el) : 0;
      el.style.setProperty("--d", `${Math.min(sib, 6) * 90}ms`);
      io.observe(el);
    });
    return () => io.disconnect();
  }, [a, b]);
}

/** Kursor bulat yang mengikuti mouse dengan sedikit lambat, membesar di atas tombol. */
export function Kursor() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!matchMedia("(pointer:fine)").matches) return;
    const el = ref.current!;
    document.documentElement.classList.add("pakai-kursor");
    let x = innerWidth / 2, y = innerHeight / 2, tx = x, ty = y, raf = 0;
    const gerak = (e: PointerEvent) => {
      tx = e.clientX; ty = e.clientY;
      const t = e.target as HTMLElement;
      el.classList.toggle("besar", !!t.closest("button, a, .sg, select, input, tbody tr"));
    };
    const loop = () => {
      x += (tx - x) * 0.18; y += (ty - y) * 0.18;
      el.style.transform = `translate(${x}px, ${y}px)`;
      raf = requestAnimationFrame(loop);
    };
    addEventListener("pointermove", gerak);
    raf = requestAnimationFrame(loop);
    return () => { removeEventListener("pointermove", gerak); cancelAnimationFrame(raf); document.documentElement.classList.remove("pakai-kursor"); };
  }, []);
  return <div ref={ref} className="kursor" aria-hidden />;
}

/** Bilah tipis di atas yang terisi sesuai posisi scroll, plus parallax judul besar. */
export function Progres() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const upd = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const maks = document.documentElement.scrollHeight - innerHeight;
        const p = maks > 0 ? scrollY / maks : 0;
        if (ref.current) ref.current.style.transform = `scaleX(${p})`;
        const h1 = document.querySelector<HTMLElement>("main h1");
        if (h1) { h1.style.setProperty("--py", `${scrollY * 0.35}px`); h1.style.setProperty("--po", `${Math.max(0, 1 - scrollY / 500)}`); }
      });
    };
    addEventListener("scroll", upd, { passive: true });
    upd();
    return () => removeEventListener("scroll", upd);
  }, []);
  return <div className="progres" ref={ref} aria-hidden />;
}

/** Teks berjalan tanpa henti, gaya pita di situs referensi. */
export function Marquee({ isi }: { isi: string[] }) {
  const baris = isi.join("  ✦  ") + "  ✦  ";
  return (
    <div className="marquee" aria-hidden>
      <div className="jalur"><span>{baris}</span><span>{baris}</span></div>
    </div>
  );
}

/** Pecah teks jadi huruf yang naik satu per satu. */
export function Pecah({ children, jeda = 0 }: { children: string; jeda?: number }): ReactNode {
  return <span className="pecah" aria-label={children}>
    {[...children].map((h, i) => <span key={i} aria-hidden style={{ animationDelay: `${jeda + i * 45}ms` }}>{h === " " ? " " : h}</span>)}
  </span>;
}
