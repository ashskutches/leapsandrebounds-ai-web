/**
 * The rebounder in three dimensions, built from measurements of the real one (the studio
 * photographs of July 2025 and the notes with the product photos). One unit is an inch.
 *
 * Six straight legs, 72 cords over a black tube, a cover of six sewn panels, the coloured band
 * and the mat with its wordmark on the far side. The 40 and the 48 inch differ only in width.
 */
import * as THREE from "three";

export type Size = "40" | "48";
/** The cords and the band as the photographs show them, which is not quite the colour of the buttons. */
const COLORS: Record<string, string> = { green: "#5fd062", red: "#d2213a", orange: "#e57b38", grey: "#c4c4c6", blue: "#5a9fe2", pink: "#e56aa6", purple: "#5f439d" };
export const cordColor = (color: string) => COLORS[color] ?? COLORS.grey!;

const TUBE = 0.75, CORD = 0.2, LEG = 12, CORDS = 72;
/** The height of the tube's middle, and of the mat, above the floor. */
export const RIM = LEG + TUBE;
const MAT = RIM + 0.05;
/** Where one part ends and the next begins, as shares of the radius, measured straight from above. */
const AT = { mat: 0.645, band: 0.715, sheet: 0.775, cover: 0.748 };
const TAU = Math.PI * 2;

/** The same "random" numbers every time, so the model never changes between two looks. */
function dice(seed: number) { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
/** Soft waves round the ring that meet themselves. */
function waves(seed: number, from: number, to: number, count: number) {
  const r = dice(seed), w = Array.from({ length: count }, () => ({ f: Math.round(from + r() * (to - from)), p: r() * TAU, a: 0.4 + r() * 0.6 })), all = w.reduce((n, x) => n + x.a, 0);
  return (t: number) => w.reduce((n, x) => n + Math.sin(t * x.f + x.p) * x.a, 0) / all;
}

function canvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat?: [number, number], color = false): THREE.CanvasTexture {
  const el = document.createElement("canvas"); el.width = w; el.height = h;
  draw(el.getContext("2d")!);
  const t = new THREE.CanvasTexture(el);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (repeat) t.repeat.set(...repeat);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const gray = (v: number) => `rgb(${v},${v},${v})`;
/** A plain weave, as heights. */
const weave = (repeat: [number, number], cells = 16, seed = 5) => canvas(256, 256, c => {
  const r = dice(seed), s = 256 / cells;
  c.fillStyle = gray(70); c.fillRect(0, 0, 256, 256);
  for (let y = 0; y < cells; y++) for (let x = 0; x < cells; x++) {
    const over = (x + y) % 2 === 0, v = 150 + r() * 60, g = over ? c.createLinearGradient(x * s, 0, x * s + s, 0) : c.createLinearGradient(0, y * s, 0, y * s + s);
    g.addColorStop(0, gray(90)); g.addColorStop(0.5, gray(v)); g.addColorStop(1, gray(90));
    c.fillStyle = g; c.fillRect(x * s + (over ? 0 : s * 0.08), y * s + (over ? s * 0.08 : 0), over ? s : s * 0.84, over ? s * 0.84 : s);
  }
}, repeat);

/** A flat ring drawn as a grid, so that its height, edges and texture can follow the angle. */
function ring(inner: (t: number) => number, outer: (t: number) => number, height: (t: number, s: number) => number, across: number, round = 360): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  for (let i = 0; i <= round; i++) for (let j = 0; j <= across; j++) {
    const t = (i / round) * TAU, s = j / across, r = inner(t) + (outer(t) - inner(t)) * s;
    pos.push(Math.sin(t) * r, height(t, s), Math.cos(t) * r); uv.push(i / round, s);
    if (i < round && j < across) { const a = i * (across + 1) + j, b = a + across + 1; index.push(a, a + 1, b, b, a + 1, b + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
  g.computeVertexNormals();
  // The seam where the ring closes is lit as one surface.
  const n = g.attributes.normal!, last = round * (across + 1);
  for (let j = 0; j <= across; j++) { const v = new THREE.Vector3().fromBufferAttribute(n, j).add(new THREE.Vector3().fromBufferAttribute(n, last + j)).normalize(); n.setXYZ(j, v.x, v.y, v.z); n.setXYZ(last + j, v.x, v.y, v.z); }
  return g;
}

export interface Rebounder { group: THREE.Group; setColor: (color: string) => void; dispose: () => void }

/** `wordmark` is the printed name, white on nothing. */
export function buildRebounder(size: Size, color: string, wordmark: THREE.Texture): Rebounder {
  const R = Number(size) / 2, Rc = R - TUBE, group = new THREE.Group();
  const trash: { dispose: () => void }[] = [], keep = <T extends { dispose: () => void }>(x: T) => { trash.push(x); return x; };
  const add = (g: THREE.BufferGeometry, m: THREE.Material, shadow = true) => { const mesh = new THREE.Mesh(keep(g), m); mesh.castShadow = shadow; mesh.receiveShadow = true; group.add(mesh); return mesh; };

  // ── The steel: a round tube and six legs, all powder coated in matte black ──
  const steel = keep(new THREE.MeshPhysicalMaterial({ color: "#060607", roughness: 0.45, metalness: 0.2, clearcoat: 0.2, clearcoatRoughness: 0.55 }));
  const rubber = keep(new THREE.MeshPhysicalMaterial({ color: "#050505", roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.4 }));
  const tube = add(new THREE.TorusGeometry(Rc, TUBE, 24, 240), steel); tube.rotation.x = Math.PI / 2; tube.position.y = RIM;
  const leg = keep(new THREE.CylinderGeometry(TUBE * 0.98, TUBE * 0.98, LEG + 0.2, 32)), foot = keep(new THREE.LatheGeometry([[0, 0], [0.84, 0], [0.95, 0.07], [0.97, 0.25], [0.93, 1.0], [0.89, 1.72], [0.85, 1.82], [0.73, 1.84]].map(([x, y]) => new THREE.Vector2(x, y)), 40));
  const cap = keep(new THREE.TorusGeometry(TUBE * 0.98, 0.07, 10, 32));
  for (let i = 0; i < 6; i++) {
    // Nobody stands behind a leg: two are at the front, two at the sides and two at the back.
    const t = (i / 6) * TAU + TAU / 12, x = Math.sin(t) * Rc, z = Math.cos(t) * Rc;
    for (const [g, m, y, flat] of [[leg, steel, LEG / 2 + 0.1, false], [foot, rubber, 0, false], [cap, steel, LEG - 0.15, true]] as const) {
      const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); if (flat) mesh.rotation.x = Math.PI / 2; mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
    }
  }

  // ── The mat, one sheet that goes on under the band, and the printed name ────
  const sheetBump = keep(weave([R * 1.6, R * 1.6]));
  const mesh = keep(new THREE.MeshPhysicalMaterial({ color: "#14171b", roughness: 0.6, bumpMap: sheetBump, bumpScale: 0.6, sheen: 0.18, sheenRoughness: 0.5, sheenColor: new THREE.Color("#59616b"), side: THREE.DoubleSide }));
  const sheet = new THREE.CircleGeometry(R * AT.sheet, 180); sheet.rotateX(-Math.PI / 2); sheet.translate(0, MAT, 0); add(sheet, mesh);
  const wide = R * 0.577, high = wide * (238 / 2210);
  wordmark.colorSpace = THREE.SRGBColorSpace; wordmark.anisotropy = 16;
  const print = keep(new THREE.MeshStandardMaterial({ map: wordmark, transparent: true, roughness: 0.7, color: "#f4f4f2", polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, bumpMap: sheetBump, bumpScale: 0.2 }));
  const name = new THREE.PlaneGeometry(wide, high); name.rotateX(-Math.PI / 2); name.translate(0, MAT + 0.02, -R * 0.475); add(name, print, false);

  // ── The band, sewn on with rows of stitches ────────────────────────────────
  const stitches = keep(canvas(512, 64, c => {
    c.fillStyle = gray(170); c.fillRect(0, 0, 512, 64);
    for (let x = 0; x < 512; x += 4) { c.fillStyle = `rgba(255,255,255,${x % 8 ? 0.12 : 0})`; c.fillRect(x, 0, 2, 64); }
    for (const y of [9, 21, 32, 43, 55]) { c.fillStyle = gray(105); c.fillRect(0, y - 2, 512, 4); for (let x = 0; x < 512; x += 16) { c.fillStyle = gray(215); c.fillRect(x + 2, y - 1.5, 11, 3); } }
  }, [28, 1]));
  const shade = keep(canvas(512, 64, c => {
    c.fillStyle = gray(255); c.fillRect(0, 0, 512, 64);
    for (const y of [9, 21, 32, 43, 55]) { c.fillStyle = "rgba(0,0,0,0.09)"; c.fillRect(0, y - 1, 512, 2); }
  }, [28, 1], true));
  const band = keep(new THREE.MeshPhysicalMaterial({ roughness: 0.78, map: shade, bumpMap: stitches, bumpScale: 0.45, sheen: 0.4, sheenRoughness: 0.6, side: THREE.DoubleSide }));
  const in1 = waves(11, 9, 26, 5), out1 = waves(12, 9, 30, 5), up1 = waves(13, 14, 40, 6);
  add(ring(t => R * AT.mat + in1(t) * 0.1, t => R * AT.band + out1(t) * 0.09, (t, s) => MAT + 0.1 + Math.sin(s * Math.PI) * 0.05 + up1(t) * 0.05, 6), band);

  // The strip between the band and the cover: open mesh, lighter where nothing lies behind it.
  const strip = keep(canvas(64, 8, c => { c.fillStyle = "#101113"; c.fillRect(0, 0, 64, 8); const g = c.createLinearGradient(14, 0, 46, 0); g.addColorStop(0, "#101113"); g.addColorStop(0.25, "#3b3d41"); g.addColorStop(0.75, "#3b3d41"); g.addColorStop(1, "#101113"); c.fillStyle = g; c.fillRect(14, 0, 32, 8); }, [CORDS / 1.5, 1], true));
  add(ring(() => R * (AT.band - 0.01), () => R * (AT.cover + 0.012), () => MAT + 0.03, 1), keep(new THREE.MeshPhysicalMaterial({ map: strip, roughness: 0.85, bumpMap: sheetBump, bumpScale: 0.6 })), false);

  // ── The tabs the cords pull on. They show as lighter and darker patches behind the cover ──
  const strap = keep(new THREE.MeshPhysicalMaterial({ color: "#121315", roughness: 0.8, side: THREE.DoubleSide, bumpMap: sheetBump, bumpScale: 0.5 }));
  const tab = new THREE.BufferGeometry(), points: number[] = [];
  // Loosely in pairs, and never quite the same twice.
  const chance = dice(41), spread = Array.from({ length: CORDS }, (_, i) => ((i + (i % 2 ? -0.1 : 0.1) + (chance() - 0.5) * 0.16) / CORDS) * TAU + TAU / 144);
  for (const t of spread) {
    const p = (r: number, d: number, y: number) => [Math.sin(t + d) * R * r, y, Math.cos(t + d) * R * r], a = p(AT.sheet - 0.02, -0.03, MAT - 0.04), b = p(AT.sheet - 0.02, 0.03, MAT - 0.04), c = p(0.8, 0.012, MAT - 0.12), d = p(0.8, -0.012, MAT - 0.12);
    points.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  tab.setAttribute("position", new THREE.Float32BufferAttribute(points, 3)); tab.computeVertexNormals(); add(tab, strap);

  // ── The cords: from the tab over the tube, round it, and back underneath ────
  const braid = keep(canvas(64, 64, c => {
    c.fillStyle = gray(120); c.fillRect(0, 0, 64, 64); c.lineWidth = 5;
    for (let i = -64; i < 128; i += 16) { c.strokeStyle = gray(215); c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 64, 64); c.stroke(); c.strokeStyle = gray(60); c.beginPath(); c.moveTo(i + 8, 0); c.lineTo(i + 72, 64); c.stroke(); }
  }, [46, 3]));
  const threads = keep(canvas(64, 64, c => {
    c.fillStyle = gray(255); c.fillRect(0, 0, 64, 64); c.lineWidth = 3.5; c.strokeStyle = "rgba(0,0,0,0.3)";
    for (let i = -64; i < 128; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 64, 64); c.stroke(); }
    c.lineWidth = 1.5; c.strokeStyle = "rgba(0,0,0,0.14)"; for (let i = 0; i < 192; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i - 64, 64); c.stroke(); }
  }, [40, 3], true));
  const cord = keep(new THREE.MeshPhysicalMaterial({ roughness: 0.72, map: threads, bumpMap: braid, bumpScale: 1.2, sheen: 0.5, sheenRoughness: 0.5 }));
  const o = TUBE + CORD * 0.94, path: THREE.Vector3[] = [], lean = 0.2;
  path.push(new THREE.Vector3(lean, MAT - RIM + 0.02, R * 0.79 - Rc), new THREE.Vector3(lean * 0.9, o * 0.72, -o * 0.95));
  for (let a = 100; a >= -100; a -= 20) { const v = (a * Math.PI) / 180; path.push(new THREE.Vector3((a / 100) * lean * 0.75, Math.sin(v) * o, Math.cos(v) * o)); }
  path.push(new THREE.Vector3(-lean * 0.9, -o * 0.62, -o * 1.05), new THREE.Vector3(-lean, MAT - RIM - 0.1, R * 0.79 - Rc));
  const loop = keep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path, false, "centripetal"), 72, CORD, 12));
  const cords = new THREE.InstancedMesh(loop, cord, CORDS), at = new THREE.Object3D(), r = dice(77);
  spread.forEach((t, i) => { at.position.set(Math.sin(t) * Rc, RIM, Math.cos(t) * Rc); at.rotation.set(0, t + (r() - 0.5) * 0.02, 0); at.updateMatrix(); cords.setMatrixAt(i, at.matrix); });
  cords.castShadow = cords.receiveShadow = true; group.add(cords); trash.push(cords);

  // ── The cover: six panels sewn together, with a hem at both edges ──────────
  const cloth = keep(canvas(256, 256, c => {
    const d = dice(3); c.fillStyle = gray(128); c.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 2) for (let x = 0; x < 256; x += 2) { c.fillStyle = gray(105 + d() * 46 + ((x + y) % 4 ? 0 : 16)); c.fillRect(x, y, 2, 2); }
  }, [60, 4]));
  const cover = keep(new THREE.MeshPhysicalMaterial({ color: "#070708", roughness: 0.78, bumpMap: cloth, bumpScale: 0.35, sheen: 0.1, sheenRoughness: 0.6, sheenColor: new THREE.Color("#4a4a50"), side: THREE.DoubleSide }));
  const seams = Array.from({ length: 6 }, (_, i) => ((i + 0.1) / 6) * TAU), long = waves(21, 5, 17, 5), fine = waves(22, 20, 52, 7), edge = waves(23, 24, 66, 7), drop = waves(24, 16, 48, 6);
  const near = (t: number) => { let m = 9; for (const s of seams) { const d = Math.abs(((t - s + Math.PI * 3) % TAU) - Math.PI); m = Math.min(m, d); } return m * R; };
  const top = RIM + TUBE + CORD * 2 + 0.16, EDGE = R - 0.02, inside = MAT + 0.42;
  const lie = (t: number, s: number) => {
    // Up from the mat, flat over the tube, then a little way down outside it.
    const x = R * AT.cover + (EDGE - R * AT.cover) * s, over = (x - Rc) / (EDGE - Rc);
    const base = x < Rc ? inside + (top - inside) * Math.sin(Math.min(1, (x - R * AT.cover) / (Rc - R * AT.cover)) * (Math.PI / 2)) : top - Math.max(0, over) ** 2 * 0.24;
    const middle = Math.sin(s * Math.PI), dip = Math.exp(-((near(t) / 0.16) ** 2)) * 0.13 + Math.exp(-((near(t) / 0.9) ** 2)) * 0.07;
    const hem = Math.exp(-(((s - 0.045) / 0.03) ** 2)) * 0.05 - Math.exp(-(((s - 0.1) / 0.012) ** 2)) * 0.05 + Math.exp(-(((s - 0.965) / 0.02) ** 2)) * 0.05;
    return base + hem + middle * (long(t + s * 0.5) * 0.12 + fine(t - s * 0.35) * 0.075) - dip * (0.3 + middle * 0.7) + (s > 0.9 ? drop(t) * (s - 0.9) * 0.9 : 0);
  };
  add(ring(t => R * AT.cover + edge(t) * 0.07, t => EDGE + edge(t + 1) * 0.1, lie, 56, 900), cover);
  // The hem that hangs over the edge, and its underside, so the cloth has a thickness.
  add(ring(t => EDGE + edge(t + 1) * 0.1, t => EDGE - 0.08 + edge(t + 1) * 0.1, (t, s) => lie(t, 1) - s * 0.16, 2, 900), cover);
  add(ring(t => R * AT.cover + edge(t) * 0.07, t => R * AT.cover + 0.05 + edge(t) * 0.07, (t, s) => lie(t, 0) - s * 0.22, 2, 900), cover);

  const setColor = (id: string) => { const v = new THREE.Color(cordColor(id)); cord.color.copy(v); cord.sheenColor.copy(v).lerp(new THREE.Color("#ffffff"), 0.4); band.color.copy(v); band.sheenColor.copy(cord.sheenColor); };
  setColor(color);
  return { group, setColor, dispose: () => { for (const x of trash) x.dispose(); } };
}
