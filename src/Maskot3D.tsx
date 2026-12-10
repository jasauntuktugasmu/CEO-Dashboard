// Maskot Pembimbingmu (kepala bertoga) sebagai objek 3D, dibangun dari kode mengikuti logo.
import { useEffect, useRef } from "react";
import * as THREE from "three";

const HIJAU = 0x84b49a;      // hijau logo
const HIJAU_TUA = 0x4f8a6c;  // mata & senyum

// Titik dari logo (piksel), dipusatkan dan dibalik sumbu Y.
const P = (x: number, y: number) => new THREE.Vector3((x - 966) / 100, -(y - 885) / 100, 0);

export default function Maskot3D() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = ref.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    box.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.set(0, 0.1, 10.5);

    scene.add(new THREE.HemisphereLight(0xeef5ef, 0x08110d, 1.4));
    const kunci = new THREE.DirectionalLight(0xeef5ef, 2.6); kunci.position.set(-4, 5, 6); scene.add(kunci);
    const tepi = new THREE.DirectionalLight(0xfff1c8, 2.4); tepi.position.set(5, 3, -4); scene.add(tepi);

    const bahan = new THREE.MeshPhysicalMaterial({ color: HIJAU, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.25 });
    const bahanTua = new THREE.MeshPhysicalMaterial({ color: HIJAU_TUA, roughness: 0.3, clearcoat: 0.8 });
    const R = 0.12; // tebal garis logo

    const maskot = new THREE.Group();
    const bola = (v: THREE.Vector3, r = R) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), bahan); m.position.copy(v); maskot.add(m); };
    const garis = (titik: THREE.Vector3[], tutup = false) => {
      const jalur = new THREE.CurvePath<THREE.Vector3>();
      const pts = tutup ? [...titik, titik[0]] : titik;
      for (let i = 0; i < pts.length - 1; i++) jalur.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
      maskot.add(new THREE.Mesh(new THREE.TubeGeometry(jalur, 64 * pts.length, R, 16, false), bahan));
      titik.forEach(t => bola(t));
    };
    const lengkung = (titik: THREE.Vector3[], seg = 120) => {
      maskot.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(titik), seg, R * 0.95, 16, false), bahan));
      bola(titik[0], R * 0.95); bola(titik[titik.length - 1], R * 0.95);
    };

    // Toga: belah ketupat + pita + rumbai.
    const toga = new THREE.Group();
    maskot.add(toga);
    garis([P(966, 712), P(1176, 803), P(966, 856), P(758, 803)], true);
    garis([P(845, 828), P(845, 893), P(1093, 893), P(1093, 828)]);
    lengkung([P(822, 828), P(802, 850), P(793, 878), P(790, 900)], 40);
    bola(P(790, 904), R * 1.5);

    // Wajah: kontur terbuka di bawah toga.
    lengkung([P(826, 906), P(810, 955), P(820, 1008), P(872, 1048), P(966, 1062), P(1060, 1048), P(1112, 1008), P(1122, 955), P(1106, 906)]);

    // Mata (bisa berkedip) dan senyum.
    const ekstrusi = { depth: 0.08, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 6, curveSegments: 32 };
    const mata: THREE.Mesh[] = [];
    for (const x of [928, 1003]) {
      const s = new THREE.Shape();
      s.moveTo(0, 0.24);
      s.bezierCurveTo(0.17, 0.12, 0.2, -0.1, 0.1, -0.17);
      s.bezierCurveTo(0.04, -0.2, -0.04, -0.2, -0.1, -0.17);
      s.bezierCurveTo(-0.2, -0.1, -0.17, 0.12, 0, 0.24);
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, ekstrusi), bahanTua);
      m.position.copy(P(x, 958)); m.position.z = -0.04;
      maskot.add(m); mata.push(m);
    }
    const sn = new THREE.Shape();
    sn.moveTo(-0.36, 0); sn.lineTo(0.36, 0);
    sn.bezierCurveTo(0.24, -0.22, -0.24, -0.22, -0.36, 0);
    const senyum = new THREE.Mesh(new THREE.ExtrudeGeometry(sn, ekstrusi), bahanTua);
    senyum.position.copy(P(965, 993)); senyum.position.z = -0.04;
    maskot.add(senyum);

    // Sedikit miring supaya terlihat 3D sejak awal.
    maskot.scale.setScalar(1.05);
    scene.add(maskot);

    // Ukuran mengikuti kotak.
    const ukur = () => {
      const w = box.clientWidth, h = box.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(ukur); ro.observe(box); ukur();

    // Mouse & scroll.
    let mx = 0, my = 0, rx = 0, ry = 0;
    const gerak = (e: PointerEvent) => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; };
    addEventListener("pointermove", gerak);

    // Hanya menggambar saat terlihat.
    let terlihat = true;
    const io = new IntersectionObserver(([e]) => { terlihat = e.isIntersecting; });
    io.observe(box);

    const mulai = performance.now();
    let raf = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (!terlihat || document.hidden) return;
      const d = (t - mulai) / 1000;
      // Masuk: berputar dari samping dan membesar.
      const masuk = Math.min(1, d / 1.6), e = 1 - Math.pow(1 - masuk, 4);
      const gulir = Math.min(1, scrollY / 600);
      rx += (my * 0.35 - rx) * 0.06;
      ry += (mx * 0.6 - ry) * 0.06;
      maskot.rotation.y = (1 - e) * -2.4 + Math.sin(d * 0.7) * 0.35 + ry + gulir * 1.2;
      maskot.rotation.x = rx + Math.sin(d * 0.5) * 0.06 + gulir * 0.3;
      maskot.position.y = Math.sin(d * 1.3) * 0.12;
      maskot.scale.setScalar(1.05 * (0.6 + 0.4 * e));
      // Toga sedikit bergoyang.
      toga.rotation.z = Math.sin(d * 1.1) * 0.03;
      // Kedip tiap ±4 detik.
      const k = d % 4.2, kedip = k > 4.0 ? Math.abs(Math.cos((k - 4.0) / 0.2 * Math.PI)) : 1;
      mata.forEach(m => m.scale.y = Math.max(0.08, kedip));
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      removeEventListener("pointermove", gerak);
      scene.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
      bahan.dispose(); bahanTua.dispose(); renderer.dispose();
      box.removeChild(renderer.domElement);
    };
  }, []);

  return <div className="maskot" ref={ref} aria-hidden />;
}
