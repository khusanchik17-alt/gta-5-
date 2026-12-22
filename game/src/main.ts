import * as THREE from 'three';
import { buildCity, mulberry32, Collider, WORLD_HALF, PITCH, ROAD_W, GRID_HALF, signalState } from './city';
import { Humanoid, HumanoidLook } from './character';
import { createCar, placeCar, updateTraffic, Car, Traffic } from './vehicles';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { isTouchDevice, touch, setupTouch } from './touch';

const { clamp } = THREE.MathUtils;

function $(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} topilmadi`);
  return el;
}

// ---- Renderer / sahna -------------------------------------------------------
const canvas = $('game') as HTMLCanvasElement;
const startEl = $('start');
const locEl = $('loc');
const speedEl = $('speed');
const promptEl = $('prompt');
const minimapEl = $('minimap') as HTMLCanvasElement;

// Telefonda: antialias o'chiriladi, piksel zichligi 1.5 gacha cheklanadi (FPS uchun)
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouchDevice, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isTouchDevice ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();

// Osmon: kanvasda chizilgan gradient (kun/tun bo'yicha qayta chiziladi)
const skyCanvas = document.createElement('canvas');
skyCanvas.width = 4;
skyCanvas.height = 256;
const skyCtx = skyCanvas.getContext('2d');
const skyTex = new THREE.CanvasTexture(skyCanvas);
skyTex.colorSpace = THREE.SRGBColorSpace;
scene.background = skyTex;
// Atrof-muhit aks etishi: metall, shisha va suv yorug'likni real aks ettiradi
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.6;
scene.fog = new THREE.Fog(0xffb27a, 260, 1100);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 2000);

const hemi = new THREE.HemisphereLight(0xffc49a, 0x2a2d3a, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffb27a, 2.6);
sun.castShadow = true;
const shadowRes = isTouchDevice ? 1024 : 2048;
sun.shadow.mapSize.set(shadowRes, shadowRes);
const sc = sun.shadow.camera;
sc.left = -80;
sc.right = 80;
sc.top = 80;
sc.bottom = -80;
sc.near = 1;
sc.far = 400;
sc.updateProjectionMatrix();
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.05;
const sunTarget = new THREE.Object3D();
scene.add(sunTarget);
sun.target = sunTarget;
scene.add(sun);

const rnd = mulberry32(20261222);
const city = buildCity(scene, rnd);
const staticColliders: Collider[] = city.colliders;

// ---- Kun va tun sikli -------------------------------------------------------
const DAY_SECONDS = 360; // to'liq kun necha soniya davom etadi
let dayT = 0.72; // boshlanish: kechki payt
const sunDirNow = new THREE.Vector3();

type Pal = { top: THREE.Color; mid: THREE.Color; hor: THREE.Color; hemi: THREE.Color; sun: THREE.Color };
const palette = (top: number, mid: number, hor: number, hemiC: number, sunC: number): Pal => ({
  top: new THREE.Color(top),
  mid: new THREE.Color(mid),
  hor: new THREE.Color(hor),
  hemi: new THREE.Color(hemiC),
  sun: new THREE.Color(sunC),
});
const PAL_NIGHT = palette(0x05070f, 0x0d1730, 0x1b2a45, 0x1b2a4a, 0x8fa6d6);
const PAL_SUNSET = palette(0x26305a, 0x7a5a86, 0xffb27a, 0xffc49a, 0xff8a4a);
const PAL_DAY = palette(0x3d7cc9, 0x8cc1ea, 0xd8ecf9, 0xbfdcff, 0xfff0d8);

const skyTop = new THREE.Color();
const skyMid = new THREE.Color();
const skyHor = new THREE.Color();
const hemiTmp = new THREE.Color();
const sunTmp = new THREE.Color();

/** Uch palitraning aralashmasi (tun/quyosh botishi/kun). */
function mixPal(key: keyof Pal, wn: number, ws: number, wd: number, out: THREE.Color): void {
  const n = PAL_NIGHT[key];
  const s = PAL_SUNSET[key];
  const d = PAL_DAY[key];
  out.setRGB(n.r * wn + s.r * ws + d.r * wd, n.g * wn + s.g * ws + d.g * wd, n.b * wn + s.b * ws + d.b * wd);
}

let lastSkyT = -1;
function updateEnvironment(dt: number): void {
  dayT = (dayT + dt / DAY_SECONDS) % 1;
  const th = 2 * Math.PI * (dayT - 0.25);
  const elev = Math.sin(th);
  const wDay = clamp((elev - 0.02) / 0.28, 0, 1);
  const wNight = clamp(-elev / 0.2, 0, 1);
  const wSun = Math.max(0, 1 - wDay - wNight);

  sunDirNow.set(-0.55 * Math.cos(th), elev, 0.72 * Math.cos(th)).normalize();
  sun.intensity = 2.6 * clamp(elev * 3, 0, 1);
  mixPal('sun', wNight, wSun, wDay, sunTmp);
  sun.color.copy(sunTmp);
  mixPal('hemi', wNight, wSun, wDay, hemiTmp);
  hemi.color.copy(hemiTmp);
  hemi.intensity = 0.3 + 0.6 * wDay + 0.5 * wSun;
  scene.environmentIntensity = 0.25 + 0.6 * wDay + 0.35 * wSun;
  city.lampHeadMat.emissiveIntensity = 0.4 + 2.4 * wNight + 0.8 * wSun;

  if (Math.abs(dayT - lastSkyT) > 0.0008) {
    lastSkyT = dayT;
    mixPal('top', wNight, wSun, wDay, skyTop);
    mixPal('mid', wNight, wSun, wDay, skyMid);
    mixPal('hor', wNight, wSun, wDay, skyHor);
    drawSky();
    scene.fog?.color.copy(skyHor);
  }
}

function drawSky(): void {
  if (!skyCtx) return;
  const g = skyCtx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, skyTop.getStyle());
  g.addColorStop(0.55, skyMid.getStyle());
  g.addColorStop(1, skyHor.getStyle());
  skyCtx.fillStyle = g;
  skyCtx.fillRect(0, 0, 4, 256);
  skyTex.needsUpdate = true;
}

// ---- Mashinalar -------------------------------------------------------------
interface Parked {
  car: Car;
  x: number;
  z: number;
  heading: number;
  col: Collider;
  inUse: boolean;
}

function colliderFor(x: number, z: number, heading: number): Collider {
  const alongZ = Math.abs(Math.cos(heading)) > 0.5;
  const hx = alongZ ? 0.95 : 2.2;
  const hz = alongZ ? 2.2 : 0.95;
  return { minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz };
}

const parked: Parked[] = city.parked.map((s) => {
  const car = createCar(s.color);
  placeCar(car, s.x, s.z, s.heading);
  scene.add(car.obj);
  return { car, x: s.x, z: s.z, heading: s.heading, col: colliderFor(s.x, s.z, s.heading), inUse: false };
});

const traffic: Traffic[] = [];
for (let n = 0; n < 36; n++) {
  const axis: 'x' | 'z' = rnd() < 0.5 ? 'x' : 'z';
  const road = Math.floor(rnd() * (2 * GRID_HALF + 1)) - GRID_HALF;
  const dir: 1 | -1 = rnd() < 0.5 ? 1 : -1;
  const roadCoord = road * PITCH;
  // O'ng tomonda harakat: qator yo'l markazidan 3.5 m
  const fixed = axis === 'z' ? roadCoord + 3.5 * dir : roadCoord - 3.5 * dir;
  const car = createCar(pick([0xb3262b, 0x1f4e9c, 0xe8e8ea, 0x222428, 0xd9a21b, 0x7d8590]));
  scene.add(car.obj);
  const speed = 6 + rnd() * 8;
  traffic.push({ car, axis, fixed, pos: (rnd() * 2 - 1) * WORLD_HALF, dir, speed, v: speed });
}

// ---- Piyodalar --------------------------------------------------------------
const SKINS = [0xc68642, 0x8d5524, 0xe0ac69, 0xf1c27d, 0x6b4226, 0xa86b45];
const HAIRS = [0x0d0b0a, 0x2b1d14, 0x3a2a1f];
const SHIRTS = [0xb3262b, 0x1f4e9c, 0xe8e8ea, 0x222428, 0xd9a21b, 0x2f7d4f, 0x7d8590, 0x7a2f8f, 0xf2a7b5];
const PANTS = [0x1d2a44, 0x222326, 0x5a4a3a, 0x3b3f4a];
const HAIR_STYLES = ['cap', 'side-part', 'bob', 'spiky', 'bun'] as const;

function pick<T>(arr: T[]): T {
  return arr[Math.floor(rnd() * arr.length)];
}

function randomLook(): HumanoidLook {
  return {
    seed: Math.floor(rnd() * 1_000_000),
    height: 1.62 + rnd() * 0.24,
    skin: pick(SKINS),
    hair: pick(HAIRS),
    top: pick(SHIRTS),
    bottom: pick(PANTS),
    hairStyle: pick([...HAIR_STYLES]),
  };
}

interface Walker {
  hum: Humanoid;
  axis: 'x' | 'z';
  fixed: number;
  pos: number;
  dir: 1 | -1;
  speed: number;
}

const walkers: Walker[] = [];
for (let n = 0; n < 48; n++) {
  const axis: 'x' | 'z' = rnd() < 0.5 ? 'x' : 'z';
  const road = Math.floor(rnd() * (2 * GRID_HALF + 1)) - GRID_HALF;
  const side = rnd() < 0.5 ? -1 : 1;
  // Yo'l chetidagi piyodalar yo'li (bino margin'idan tashqarida)
  const fixed = road * PITCH + side * (ROAD_W / 2 + 2);
  const hum = new Humanoid(randomLook());
  scene.add(hum.root);
  walkers.push({
    hum,
    axis,
    fixed,
    pos: (rnd() * 2 - 1) * WORLD_HALF,
    dir: rnd() < 0.5 ? 1 : -1,
    speed: 1.2 + rnd() * 1.2,
  });
}

// ---- Qahramon ---------------------------------------------------------------
// Rasmdagi personaj: oq futbolka, qora shim, qisqa soch, terisi jigarrang
const PLAYER_LOOK: HumanoidLook = {
  seed: 7,
  height: 1.85,
  skin: 0x9a6443,
  hair: 0x0d0b0a,
  top: 0xf4f4f2,
  bottom: 0x111114,
  hairStyle: 'cap',
};
const player = new Humanoid(PLAYER_LOOK);
scene.add(player.root);

let mode: 'foot' | 'car' = 'foot';
let px = 0;
let py = 0;
let pz = 0;
let hvx = 0; // gorizontal tezlik
let hvz = 0;
let vy = 0;
let grounded = true;
let heading = 0;
let jumpQueued = false;

let carEntry: Parked | null = null;
let carX = 0;
let carZ = 0;
let carHeading = 0;
let carSpeed = 0;

let yaw = 0; // kamera burchagi
let pitch = 0.32;
let dist = 7;
let userCamTimer = 0;
let dragging = false;
let started = false;

const keys = new Set<string>();
/** Klaviatura yoki sensorli boshqaruv bo'yicha tugma bosilganmi. */
function touchHeld(code: string): boolean {
  switch (code) {
    case 'KeyW': case 'ArrowUp': return touch.y > 0.3;
    case 'KeyS': case 'ArrowDown': return touch.y < -0.3;
    case 'KeyA': case 'ArrowLeft': return touch.x < -0.3;
    case 'KeyD': case 'ArrowRight': return touch.x > 0.3;
    case 'ShiftLeft': case 'ShiftRight': return touch.run;
    default: return false;
  }
}
const held = (...codes: string[]): boolean => codes.some((c) => keys.has(c) || touchHeld(c));

// ---- Kiritish ---------------------------------------------------------------
window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (!started || e.repeat) return;
  if (e.code === 'KeyE') actionKey();
  if (e.code === 'Space' && mode === 'foot') jumpQueued = true;
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

/** E tugmasi: mashinaga o'tirish yoki tushish. Klaviatura va sensorli tugma ikkalasi uchun. */
function actionKey(): void {
  if (!started) return;
  if (mode === 'car') exitCar();
  else {
    const p = nearestParked();
    if (p) enterCar(p);
  }
}

setupTouch(canvas, {
  onJump: () => {
    if (started && mode === 'foot') jumpQueued = true;
  },
  onAction: actionKey,
  onStart: () => {},
});

canvas.addEventListener('mousedown', () => {
  if (!started) return;
  dragging = true;
  try {
    canvas.requestPointerLock();
  } catch {
    /* kursor qulfi ishlamasa, sichqoncha tugmasini bosib aylantirish ishlaydi */
  }
});
window.addEventListener('mouseup', () => (dragging = false));
window.addEventListener('mousemove', (e) => {
  if (!started) return;
  if (document.pointerLockElement === canvas || dragging) {
    yaw -= e.movementX * 0.003;
    pitch = clamp(pitch + e.movementY * 0.002, -0.15, 1.1);
    userCamTimer = 2.5;
  }
});
canvas.addEventListener(
  'wheel',
  (e) => {
    dist = clamp(dist + e.deltaY * 0.01, 3, 16);
  },
  { passive: true },
);

startEl.addEventListener('click', () => {
  started = true;
  startEl.style.display = 'none';
  try {
    canvas.requestPointerLock();
  } catch {
    /* ixtiyoriy */
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---- Yordamchi funksiyalar --------------------------------------------------
function lerpAngle(a: number, b: number, t: number): number {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a + d * t;
}

/** Doira (radius r) ni to'siq-quticha AABB lardan itarish. */
function resolveCircle(x: number, z: number, r: number, list: Collider[]): { x: number; z: number; hit: boolean } {
  let hit = false;
  for (const c of list) {
    const cx = clamp(x, c.minX, c.maxX);
    const cz = clamp(z, c.minZ, c.maxZ);
    const dx = x - cx;
    const dz = z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    hit = true;
    if (d2 > 1e-9) {
      const d = Math.sqrt(d2);
      const push = (r - d) / d;
      x += dx * push;
      z += dz * push;
    } else {
      // Markaz quti ichida — eng yaqin tomondan chiqarish
      const mMinX = x - c.minX;
      const mMaxX = c.maxX - x;
      const mMinZ = z - c.minZ;
      const mMaxZ = c.maxZ - z;
      const m = Math.min(mMinX, mMaxX, mMinZ, mMaxZ);
      if (m === mMinX) x = c.minX - r;
      else if (m === mMaxX) x = c.maxX + r;
      else if (m === mMinZ) z = c.minZ - r;
      else z = c.maxZ + r;
    }
  }
  return { x, z, hit };
}

/** Statik binolar + to'xtab turgan (ishlatilmayotgan) mashinalar. */
function activeColliders(): Collider[] {
  const list = staticColliders.slice();
  for (const p of parked) if (!p.inUse) list.push(p.col);
  return list;
}

function nearestParked(): Parked | null {
  let best: Parked | null = null;
  let bd = 4.2;
  for (const p of parked) {
    if (p.inUse) continue;
    const d = Math.hypot(p.x - px, p.z - pz);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  return best;
}

function enterCar(p: Parked): void {
  p.inUse = true;
  carEntry = p;
  mode = 'car';
  carX = p.x;
  carZ = p.z;
  carHeading = p.heading;
  carSpeed = 0;
  player.root.visible = false;
}

function exitCar(): void {
  const p = carEntry;
  if (!p) return;
  // Mashinaning o'ng tomoniga tushish
  px = carX + Math.cos(carHeading) * 2.2;
  pz = carZ - Math.sin(carHeading) * 2.2;
  py = 0;
  vy = 0;
  grounded = true;
  hvx = 0;
  hvz = 0;
  p.x = carX;
  p.z = carZ;
  p.heading = carHeading;
  p.col = colliderFor(p.x, p.z, p.heading);
  p.inUse = false;
  placeCar(p.car, p.x, p.z, p.heading);
  carEntry = null;
  mode = 'foot';
  carSpeed = 0;
  player.root.visible = true;
}

// ---- Yangilash --------------------------------------------------------------
function updateFoot(dt: number): void {
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  // Kamera orqasidan qaraganda oldinga va o'ngga yo'nalishlar
  const fx = -sy;
  const fz = -cy;
  const rx = cy;
  const rz = -sy;
  const ix = (held('KeyD', 'ArrowRight') ? 1 : 0) - (held('KeyA', 'ArrowLeft') ? 1 : 0);
  const iz = (held('KeyW', 'ArrowUp') ? 1 : 0) - (held('KeyS', 'ArrowDown') ? 1 : 0);
  let dx = rx * ix + fx * iz;
  let dz = rz * ix + fz * iz;
  const len = Math.hypot(dx, dz);
  if (len > 0) {
    dx /= len;
    dz /= len;
  }
  const sprint = held('ShiftLeft', 'ShiftRight');
  const target = len > 0 ? (sprint ? 7.0 : 3.2) : 0;
  const k = 1 - Math.exp(-dt * (len > 0 ? 9 : 12));
  hvx += (dx * target - hvx) * k;
  hvz += (dz * target - hvz) * k;
  px += hvx * dt;
  pz += hvz * dt;

  if (Math.hypot(hvx, hvz) > 0.3) {
    heading = lerpAngle(heading, Math.atan2(hvx, hvz), 1 - Math.exp(-dt * 12));
  }

  if (jumpQueued && grounded) {
    vy = 6.8;
    grounded = false;
  }
  jumpQueued = false;
  vy -= 20 * dt;
  py += vy * dt;
  if (py <= 0) {
    py = 0;
    vy = 0;
    grounded = true;
  }

  const res = resolveCircle(px, pz, 0.42, activeColliders());
  px = res.x;
  pz = res.z;
}

function updateCar(dt: number): void {
  const throttle = (held('KeyW', 'ArrowUp') ? 1 : 0) - (held('KeyS', 'ArrowDown') ? 1 : 0);
  const steer = (held('KeyD', 'ArrowRight') ? 1 : 0) - (held('KeyA', 'ArrowLeft') ? 1 : 0);

  if (throttle > 0) carSpeed += (carSpeed < 0 ? 20 : 11) * dt;
  else if (throttle < 0) carSpeed += (carSpeed > 0 ? -22 : -6) * dt;
  else carSpeed *= Math.exp(-0.6 * dt);
  carSpeed = clamp(carSpeed, -8, 28);

  carHeading += steer * dt * 1.7 * clamp(carSpeed / 6, -1, 1);
  carX += Math.sin(carHeading) * carSpeed * dt;
  carZ += Math.cos(carHeading) * carSpeed * dt;

  const res = resolveCircle(carX, carZ, 1.5, activeColliders());
  if (res.hit) carSpeed *= 0.3;
  carX = res.x;
  carZ = res.z;

  if (carEntry) {
    placeCar(carEntry.car, carX, carZ, carHeading);
    for (const w of carEntry.car.wheels) w.rotation.x += (carSpeed * dt) / 0.36;
  }
  player.root.position.set(carX, 0, carZ);
}

function updateCamera(dt: number, tx: number, ty: number, tz: number): void {
  if (userCamTimer > 0) userCamTimer -= dt;
  if (mode === 'car' && userCamTimer <= 0) {
    yaw = lerpAngle(yaw, carHeading + Math.PI, 1 - Math.exp(-dt * 2.5));
  }
  const cp = Math.cos(pitch);
  camera.position.set(tx + Math.sin(yaw) * cp * dist, ty + Math.sin(pitch) * dist, tz + Math.cos(yaw) * cp * dist);
  if (camera.position.y < 0.5) camera.position.y = 0.5;
  camera.lookAt(tx, ty, tz);
}

function updateTrafficAndWalkers(dt: number, t: number): void {
  for (const tr of traffic) updateTraffic(tr, dt, WORLD_HALF, t, traffic);
  for (const w of walkers) {
    w.pos += w.dir * w.speed * dt;
    if (w.pos > WORLD_HALF) w.pos -= 2 * WORLD_HALF;
    if (w.pos < -WORLD_HALF) w.pos += 2 * WORLD_HALF;
    const root = w.hum.root;
    if (w.axis === 'z') {
      root.position.set(w.fixed, 0, w.pos);
      root.rotation.y = w.dir > 0 ? 0 : Math.PI;
    } else {
      root.position.set(w.pos, 0, w.fixed);
      root.rotation.y = w.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    w.hum.update(dt, w.speed, false, t);
  }
}

/** Hudud nomi: port (g'arb), turar joy (sharq), markaz. */
function districtName(x: number, z: number): string {
  if (x < -3 * PITCH) return 'Kanal bo\'yi hududi';
  if (x > 3 * PITCH) return 'Turar joy hududi';
  const d = Math.hypot(x, z);
  if (d < 120) return 'Markaziy blok';
  return "O'rta shahar";
}

function clockText(): string {
  const total = dayT * 24;
  const hh = Math.floor(total);
  const mm = Math.floor((total - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

// ---- Minimap ----------------------------------------------------------------
const MM = 200;
const mmBase = document.createElement('canvas');
mmBase.width = MM;
mmBase.height = MM;
const mg = mmBase.getContext('2d');
const mctx = minimapEl.getContext('2d');
const toMap = (v: number) => ((v + WORLD_HALF) / (2 * WORLD_HALF)) * MM;
if (mg) {
  mg.fillStyle = '#4a4f57';
  mg.fillRect(0, 0, MM, MM);
  mg.fillStyle = '#1a1c20';
  const roadPx = (ROAD_W / (2 * WORLD_HALF)) * MM;
  for (let i = -GRID_HALF; i <= GRID_HALF; i++) {
    mg.fillRect(toMap(i * PITCH) - roadPx / 2, 0, roadPx, MM);
    mg.fillRect(0, toMap(i * PITCH) - roadPx / 2, MM, roadPx);
  }
}

function drawMinimap(x: number, z: number, h: number): void {
  if (!mctx) return;
  mctx.clearRect(0, 0, MM, MM);
  mctx.drawImage(mmBase, 0, 0);
  mctx.save();
  mctx.translate(toMap(x), toMap(z));
  // Kanvasda y = z; yo'nalish (sin h, cos h) → burchak π/2 - h
  mctx.rotate(Math.PI / 2 - h);
  mctx.fillStyle = mode === 'car' ? '#7cfc7c' : '#ffd166';
  mctx.beginPath();
  mctx.moveTo(8, 0);
  mctx.lineTo(-5, -5);
  mctx.lineTo(-5, 5);
  mctx.closePath();
  mctx.fill();
  mctx.restore();
}

// ---- Asosiy sikl ------------------------------------------------------------
const sunDirTarget = new THREE.Vector3();
const clock = new THREE.Clock();
let elapsed = 0;
let lastLoc = '';
let lastSpeed = '';
let lastPrompt = '';

function frame(): void {
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  updateEnvironment(dt);
  city.setSignals(signalState('z', elapsed), signalState('x', elapsed));
  updateTrafficAndWalkers(dt, elapsed);

  if (started) {
    if (mode === 'foot') {
      updateFoot(dt);
      player.root.position.set(px, py, pz);
      player.root.rotation.y = heading;
      player.update(dt, Math.hypot(hvx, hvz), !grounded, elapsed);
    } else {
      updateCar(dt);
    }
  } else {
    player.update(dt, 0, false, elapsed);
  }

  // Sensorli ekranda surish: kamerani aylantirish
  if (touch.lookDx !== 0 || touch.lookDy !== 0) {
    yaw -= touch.lookDx * 0.006;
    pitch = clamp(pitch + touch.lookDy * 0.004, -0.15, 1.1);
    userCamTimer = 2.5;
    touch.lookDx = 0;
    touch.lookDy = 0;
  }

  // Kamera
  const focusX = mode === 'car' ? carX : px;
  const focusZ = mode === 'car' ? carZ : pz;
  const focusY = mode === 'car' ? 1.3 : 1.6 + py;
  updateCamera(dt, focusX, focusY, focusZ);

  // Quyosh soyasi kamera atrofida
  sunDirTarget.copy(sunDirNow);
  sunTarget.position.set(focusX, 0, focusZ);
  sun.position.copy(sunTarget.position).addScaledVector(sunDirTarget, 150);

  // HUD
  const loc = `${districtName(focusX, focusZ)} · ${clockText()}`;
  if (loc !== lastLoc) {
    locEl.textContent = loc;
    lastLoc = loc;
  }
  const speedText = mode === 'car' ? `${Math.round(Math.abs(carSpeed) * 3.6)} km/h` : '';
  if (speedText !== lastSpeed) {
    speedEl.textContent = speedText;
    lastSpeed = speedText;
  }
  let prompt = '';
  if (started) {
    if (mode === 'car') prompt = '[E] Mashinadan tushish';
    else if (nearestParked()) prompt = "[E] Mashinaga o'tirish";
  }
  if (prompt !== lastPrompt) {
    promptEl.textContent = prompt;
    promptEl.style.opacity = prompt ? '1' : '0';
    lastPrompt = prompt;
  }
  drawMinimap(focusX, focusZ, mode === 'car' ? carHeading : heading);

  renderer.render(scene, camera);
}

renderer.setAnimationLoop(frame);
