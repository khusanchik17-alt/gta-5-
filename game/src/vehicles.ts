import * as THREE from 'three';
import { PITCH, ROAD_W, signalState } from './city';

export interface Car {
  obj: THREE.Group;
  wheels: THREE.Object3D[];
}

const glassMat = new THREE.MeshStandardMaterial({ color: 0x1b2433, roughness: 0.15, metalness: 0.4 });
const wheelMat = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.9 });
const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff1c9, emissiveIntensity: 1.5 });
const tailMat = new THREE.MeshStandardMaterial({ color: 0xff2020, emissive: 0xff1010, emissiveIntensity: 1.2 });

/** Yon profilidan (uzunlik × balandlik) chiqarilgan, qirralari yumaloq kuzov. */
function extrudedProfile(pts: [number, number][], width: number, bevel: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let k = 1; k < pts.length; k++) shape.lineTo(pts[k][0], pts[k][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments: 6,
  });
  // Shakl (u, v) → (-z, y); chiqarish o'qi → x (kenglik)
  geo.rotateY(Math.PI / 2);
  geo.center();
  return geo;
}

// Kuzov: uzunligi 4.3, balandligi ~0.2..0.95, qirralari yumaloq
const bodyGeo = extrudedProfile(
  [
    [-2.05, 0.3],
    [-2.05, 0.62],
    [-1.9, 0.8],
    [1.7, 0.8],
    [2.05, 0.66],
    [2.05, 0.3],
  ],
  1.8,
  0.08,
);
// Kabina: trapetsiya, tepasi yumaloq
const cabinGeo = extrudedProfile(
  [
    [-1.2, 0.8],
    [-1.0, 1.4],
    [0.2, 1.62],
    [0.7, 1.4],
    [1.0, 0.8],
  ],
  1.5,
  0.06,
);
cabinGeo.translate(0, 0, -0.15);
const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 14);
wheelGeo.rotateZ(Math.PI / 2);
const lightGeo = new THREE.BoxGeometry(0.4, 0.14, 0.05);

export function createCar(color: number): Car {
  const obj = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.3 });
  const body = new THREE.Mesh(bodyGeo, paint);
  body.castShadow = true;
  obj.add(body);
  // Kabina: ExtrudeGeometry guruhlari — 0 = yon oynalar (shisha), 1 = qirralar (kuzov rangi)
  const cabin = new THREE.Mesh(cabinGeo, [glassMat, paint]);
  cabin.castShadow = true;
  obj.add(cabin);

  const wheels: THREE.Object3D[] = [];
  for (const [x, z] of [
    [-0.9, 1.35],
    [0.9, 1.35],
    [-0.9, -1.35],
    [0.9, -1.35],
  ]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(x, 0.36, z);
    w.castShadow = true;
    obj.add(w);
    wheels.push(w);
  }
  for (const x of [-0.6, 0.6]) {
    const head = new THREE.Mesh(lightGeo, headMat);
    head.position.set(x, 0.6, 2.17);
    obj.add(head);
    const tail = new THREE.Mesh(lightGeo, tailMat);
    tail.position.set(x, 0.6, -2.17);
    obj.add(tail);
  }
  return { obj, wheels };
}

/** Mashinani joyiga va yo'nalishiga qo'yish. Oldi = (sin h, cos h). */
export function placeCar(car: Car, x: number, z: number, heading: number): void {
  car.obj.position.set(x, 0, z);
  car.obj.rotation.y = heading;
}

export interface Traffic {
  car: Car;
  axis: 'x' | 'z'; // qaysi o'q bo'ylab harakatlanadi
  fixed: number; // boshqa o'qdagi koordinata (yo'l chizig'i + qator)
  pos: number;
  dir: 1 | -1;
  speed: number; // odatiy tezlik (cruise)
  v: number; // joriy tezlik
}

const CAR_LEN = 4.3;
const ACCEL = 6;
const BRAKE = 12;

/**
 * Trafik mashinasini yo'l bo'ylab siljitish.
 * Svetofor qizil/sariq bo'lsa, to'xtash chizig'idan oldin sekinlashadi.
 * time — o'yin soati (svetofor sikli uchun).
 */
/** Shu yo'lakda oldindagi eng yaqin mashina: masofa (markazdan markazgacha) va tezligi. */
function leaderOf(t: Traffic, all: Traffic[], half: number): { d: number; v: number } | null {
  const span = 2 * half;
  let best: { d: number; v: number } | null = null;
  for (const o of all) {
    if (o === t || o.axis !== t.axis || o.dir !== t.dir || o.fixed !== t.fixed) continue;
    let d = t.dir * (o.pos - t.pos);
    while (d < 0) d += span;
    while (d >= span) d -= span;
    if (best === null || d < best.d) best = { d, v: o.v };
  }
  return best;
}

export function updateTraffic(t: Traffic, dt: number, half: number, time: number, all: Traffic[]): void {
  const state = signalState(t.axis, time);

  // Oldingi chorraha chizig'igacha masofa
  const d =
    t.dir > 0
      ? Math.ceil((t.pos + 0.01) / PITCH) * PITCH - t.pos
      : t.pos - Math.floor((t.pos - 0.01) / PITCH) * PITCH;
  const stopDist = d - (ROAD_W / 2 + 1.5);

  let target = t.speed;
  const mustStop = state === 'red' || (state === 'yellow' && stopDist > 12);
  if (mustStop && stopDist > -1 && stopDist < 35) {
    target = stopDist > 1.5 ? Math.min(t.speed, Math.sqrt(2 * BRAKE * stopDist)) : 0;
  }

  // Navbat: oldingi mashina bilan orasidagi masofaga qarab tezlikni cheklash
  const lead = leaderOf(t, all, half);
  if (lead) {
    const gap = lead.d - CAR_LEN; // bamperlar orasidagi masofa
    if (gap < 1.5) target = 0;
    else if (gap < 10) target = Math.min(target, (lead.v * (gap - 1.5)) / 8.5);
  }

  if (t.v < target) t.v = Math.min(target, t.v + ACCEL * dt);
  else t.v = Math.max(target, t.v - BRAKE * dt);

  t.pos += t.dir * t.v * dt;
  if (t.pos > half) t.pos -= 2 * half;
  if (t.pos < -half) t.pos += 2 * half;

  if (t.axis === 'z') {
    placeCar(t.car, t.fixed, t.pos, t.dir > 0 ? 0 : Math.PI);
  } else {
    placeCar(t.car, t.pos, t.fixed, t.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
  }
  const spin = (t.dir * t.v * dt) / 0.36;
  for (const w of t.car.wheels) w.rotation.x += spin;
}
