/** The room the rebounder stands in: white, with large soft lamps, as in a product photograph. And where it is seen from. */
import * as THREE from "three";
import { RIM } from "./model";

/** `turn` goes round it, in degrees: 0 has the name on the far side, the right way up. `tilt` is how high it is seen from. */
export interface Angle { turn: number; tilt: number }
export const FOV = 26;

/** What the black steel and the cords mirror. */
export function lamps(renderer: THREE.WebGLRenderer): THREE.Texture {
  const room = new THREE.Scene(), box = (w: number, h: number, power: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(power, power, power), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
  };
  room.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.32, 0.32, 0.33), side: THREE.BackSide })));
  box(34, 22, 3.2, 0, 34, 6); box(10, 30, 4.2, -34, 10, 10); box(10, 30, 3, 34, 12, 4); box(40, 8, 1.8, 0, 14, -38); box(70, 70, 0.55, 0, -20, 0);
  const pm = new THREE.PMREMGenerator(renderer), out = pm.fromScene(room, 0.02).texture;
  pm.dispose(); room.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
  return out;
}

/** The soft shadow on a white floor: a wide one under the whole, and a small dark one at each foot. */
export function floor(inches: number): { mesh: THREE.Mesh; dispose: () => void } {
  const el = document.createElement("canvas"); el.width = el.height = 1024;
  const c = el.getContext("2d")!, R = inches / 2, S = R * 3.2, px = 1024 / S, spot = (x: number, z: number, r: number, a: number, mid = 0.35) => {
    const X = 512 + x * px, Y = 512 + z * px, g = c.createRadialGradient(X, Y, 0, X, Y, r * px); g.addColorStop(0, `rgba(8,9,12,${a})`); g.addColorStop(mid, `rgba(8,9,12,${a * 0.62})`); g.addColorStop(1, "rgba(8,9,12,0)"); c.fillStyle = g; c.fillRect(0, 0, 1024, 1024);
  };
  spot(0, 0, R * 1.42, 0.34, 0.5);
  for (let i = 0; i < 6; i++) { const t = (i / 6 + 1 / 12) * Math.PI * 2, x = Math.sin(t) * (R - 0.75), z = Math.cos(t) * (R - 0.75); spot(x, z, 5.4, 0.2); spot(x, z, 1.7, 0.62, 0.6); }
  const map = new THREE.CanvasTexture(el), g = new THREE.PlaneGeometry(S, S), m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
  g.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(g, m); mesh.position.y = 0.01; mesh.renderOrder = -1;
  return { mesh, dispose: () => { map.dispose(); g.dispose(); m.dispose(); } };
}

export function lights(): THREE.Object3D[] {
  const key = new THREE.DirectionalLight("#ffffff", 1.35); key.position.set(-18, 60, 26); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.05;
  Object.assign(key.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 5, far: 130 });
  const fill = new THREE.DirectionalLight("#ffffff", 0.35); fill.position.set(30, 22, 34);
  return [key, fill];
}

export function setUp(renderer: THREE.WebGLRenderer) {
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 0.8;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
}

/** Puts the camera on a ball round the middle of the rebounder. `far` in inches. */
export function look(camera: THREE.PerspectiveCamera, a: Angle, far: number, middle = RIM * 0.56) {
  const t = (a.turn * Math.PI) / 180, e = (a.tilt * Math.PI) / 180;
  camera.position.set(Math.sin(t) * Math.cos(e) * far, middle + Math.sin(e) * far, Math.cos(t) * Math.cos(e) * far);
  camera.up.set(0, 1, 0); camera.lookAt(0, middle, 0);
}
