/** The rebounder on a canvas, turned by hand. Draws only when something changed. */
import * as THREE from "three";
import { viewOf, type RebounderSize, type View } from "./angle";
import { buildRebounder, type Rebounder } from "./model";
import { FOV, floor, lamps, lights, look, setUp, type Angle } from "./studio";

const WORDMARK = "/brand/rebounder-wordmark.webp", FAR = 104;
let printed: Promise<THREE.Texture> | null = null;
const wordmark = () => (printed ??= new THREE.TextureLoader().loadAsync(WORDMARK).catch(err => { printed = null; throw err; }));

/** A scene with one rebounder in it, whose colour and size can be changed. */
class Stand {
  readonly scene = new THREE.Scene();
  private thing: Rebounder | null = null;
  private ground: ReturnType<typeof floor> | null = null;
  private size: RebounderSize | null = null;
  constructor(readonly renderer: THREE.WebGLRenderer, private readonly print: THREE.Texture) { setUp(renderer); this.scene.environment = lamps(renderer); this.scene.add(...lights()); }
  show(size: RebounderSize, color: string) {
    if (this.size === size) { this.thing!.setColor(color); return; }
    this.clear(); this.size = size;
    this.thing = buildRebounder(size, color, this.print); this.ground = floor(Number(size));
    this.scene.add(this.thing.group, this.ground.mesh);
  }
  private clear() { if (this.thing) { this.scene.remove(this.thing.group); this.thing.dispose(); } if (this.ground) { this.scene.remove(this.ground.mesh); this.ground.dispose(); } }
  get shadow() { return this.ground!.mesh; }
  dispose() { this.clear(); this.scene.environment?.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss(); }
}

export class Viewer {
  private readonly camera = new THREE.PerspectiveCamera(FOV, 1, 1, 600);
  private at: Angle; private to: Angle; private frame = 0; private big = 1;
  private readonly watch: ResizeObserver;
  private constructor(private readonly canvas: HTMLCanvasElement, private readonly stand: Stand, angle: Angle, private size: RebounderSize) {
    this.at = { ...angle }; this.to = { ...angle };
    this.watch = new ResizeObserver(() => { this.fit(); this.draw(); }); this.watch.observe(canvas.parentElement!); this.fit();
  }
  static async open(canvas: HTMLCanvasElement, o: { size: RebounderSize; color: string; angle: Angle }): Promise<Viewer> {
    const print = await wordmark(), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    const stand = new Stand(renderer, print); stand.show(o.size, o.color);
    const v = new Viewer(canvas, stand, o.angle, o.size); v.draw(); return v;
  }
  private fit() {
    const box = this.canvas.parentElement!.getBoundingClientRect(), w = Math.max(1, Math.floor(box.width)), h = Math.max(1, Math.floor(box.height));
    this.stand.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); this.stand.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Wide enough for the largest one, however narrow the box is.
    this.camera.zoom = 0.9 * Math.min(1, (w / h) / 1.18); this.camera.updateProjectionMatrix();
  }
  set(o: { size: RebounderSize; color: string }) {
    this.stand.show(o.size, o.color);
    // It grows or shrinks to its new size, so the change is seen.
    if (o.size !== this.size) { this.big = Number(this.size) / Number(o.size); this.size = o.size; }
    this.draw();
  }
  get angle() { return this.to; }
  /** At once while it is held, and smoothly when a button asks for it. */
  turnTo(a: Angle, smooth: boolean) {
    if (smooth) { const by = ((a.turn - this.at.turn) % 360 + 540) % 360 - 180; this.to = { turn: this.at.turn + by, tilt: a.tilt }; } else this.at = { ...(this.to = { ...a }) };
    this.draw();
  }
  private draw() { if (!this.frame) this.frame = requestAnimationFrame(this.step); }
  private readonly step = () => {
    this.frame = 0;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches, near = (x: number, y: number) => (still || Math.abs(y - x) < 0.08 ? y : x + (y - x) * 0.16);
    this.at = { turn: near(this.at.turn, this.to.turn), tilt: near(this.at.tilt, this.to.tilt) };
    this.big = still || Math.abs(1 - this.big) < 0.003 ? 1 : this.big + (1 - this.big) * 0.16;
    this.stand.scene.scale.set(this.big, 1, this.big);
    look(this.camera, this.at, FAR); this.stand.renderer.render(this.stand.scene, this.camera);
    if (this.at.turn !== this.to.turn || this.at.tilt !== this.to.tilt || this.big !== 1) this.draw();
  };
  dispose() { cancelAnimationFrame(this.frame); this.watch.disconnect(); this.stand.dispose(); }
}

/** One picture of it on white from exactly this angle, cut close, as a product photograph would be. */
export async function photograph(o: { size: RebounderSize; color: string; view: Pick<View, "turn" | "tilt"> }): Promise<Blob> {
  const W = 2000, H = 1700, canvas = document.createElement("canvas"), print = await wordmark();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true }); renderer.setSize(W, H, false);
  const stand = new Stand(renderer, print), camera = new THREE.PerspectiveCamera(FOV, W / H, 1, 600);
  try {
    stand.show(o.size, o.color); camera.zoom = 1.06; camera.updateProjectionMatrix(); look(camera, viewOf(o.view), FAR);
    // Where it is in the picture is measured without its shadow, which fades out.
    stand.shadow.visible = false; renderer.render(stand.scene, camera);
    const flat = document.createElement("canvas"); flat.width = W; flat.height = H;
    const c = flat.getContext("2d", { willReadFrequently: true })!; c.drawImage(canvas, 0, 0);
    const d = c.getImageData(0, 0, W, H).data; let l = W, t = H, r = 0, b = 0;
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (d[(y * W + x) * 4 + 3]! > 24) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
    if (r <= l || b <= t) throw new Error("The rebounder could not be drawn");
    const side = Math.round((r - l) * 0.05); l = Math.max(0, l - side); r = Math.min(W, r + side); t = Math.max(0, t - side); b = Math.min(H, b + side);
    stand.shadow.visible = true; renderer.render(stand.scene, camera);
    const out = document.createElement("canvas"); out.width = r - l; out.height = b - t;
    const p = out.getContext("2d")!; p.fillStyle = "#ffffff"; p.fillRect(0, 0, out.width, out.height); p.drawImage(canvas, -l, -t);
    return await new Promise<Blob>((done, fail) => out.toBlob(x => (x ? done(x) : fail(new Error("The picture could not be saved"))), "image/jpeg", 0.95));
  } finally { stand.dispose(); }
}
