import * as THREE from 'three';

export interface Car {
  obj: THREE.Group;
  wheels: THREE.Object3D[];
}

const glassMat = new THREE.MeshStandardMaterial({ color: 0x1b2433, roughness: 0.15, metalness: 0.4 });
const wheelMat = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.9 });
const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff1c9, emissiveIntensity: 1.5 });
const tailMat = new THREE.MeshStandardMaterial({ color: 0xff2020, emissive: 0xff1010, emissiveIntensity: 1.2 });

const bodyGeo = new THREE.BoxGeometry(1.9, 0.62, 4.3);
bodyGeo.translate(0, 0.5, 0);
const cabinGeo = new THREE.BoxGeometry(1.7, 0.55, 2.2);
cabinGeo.translate(0, 1.1, -0.2);
const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 14);
wheelGeo.rotateZ(Math.PI / 2);
const lightGeo = new THREE.BoxGeometry(0.4, 0.14, 0.05);

export function createCar(color: number): Car {
  const obj = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.3 });
  const body = new THREE.Mesh(bodyGeo, paint);
  body.castShadow = true;
  obj.add(body);
  // Kabina: yon tomonlari oyna, tomi kuzov rangi
  const cabin = new THREE.Mesh(cabinGeo, [glassMat, glassMat, paint, paint, glassMat, glassMat]);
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
  speed: number;
}

/** Trafik mashinasini yo'l bo'ylab siljitish (dunyo chetidan qayta boshlanadi). */
export function updateTraffic(t: Traffic, dt: number, half: number): void {
  t.pos += t.dir * t.speed * dt;
  if (t.pos > half) t.pos -= 2 * half;
  if (t.pos < -half) t.pos += 2 * half;

  if (t.axis === 'z') {
    placeCar(t.car, t.fixed, t.pos, t.dir > 0 ? 0 : Math.PI);
  } else {
    placeCar(t.car, t.pos, t.fixed, t.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
  }
  const spin = (t.dir * t.speed * dt) / 0.36;
  for (const w of t.car.wheels) w.rotation.x += spin;
}
