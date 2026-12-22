import * as THREE from 'three';

// ---- Shahar geometriyasi (original shahar: NOVA BAY) -------------------------
export const ROAD_W = 14;          // yo'l kengligi (m)
export const PITCH = 58;           // yo'l o'qlari orasidagi masofa (blok + yo'l)
export const BLOCK = PITCH - ROAD_W;
export const GRID_HALF = 5;        // yo'llar -5..5 oralig'ida
export const WORLD_HALF = (GRID_HALF + 0.5) * PITCH;

export interface Collider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface ParkedSpot {
  x: number;
  z: number;
  heading: number;
  color: number;
}

export interface CityData {
  group: THREE.Group;
  colliders: Collider[];
  parked: ParkedSpot[];
}

/** Takrorlanadigan (deterministik) tasodifiy sonlar generatori. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WALL_TINTS = [0xd9d4c7, 0xc9c3b5, 0x8a9aa8, 0x6f7f8e, 0xb8a58a, 0xe7e1d4, 0x5f6b78, 0xa48e74, 0x9fb1bd];
const CAR_COLORS = [0xb3262b, 0x1f4e9c, 0xe8e8ea, 0x222428, 0xd9a21b, 0x2f7d4f, 0x7d8590, 0xf0f0f0];

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('2D canvas is not available');
  draw(g);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/** Fasad: 4x4 m plitada 2x2 deraza. */
function facadeTexture(rnd: () => number): THREE.CanvasTexture {
  return canvasTexture(256, 256, (g) => {
    g.fillStyle = '#f2f2f2';
    g.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 2; col++) {
        const x = col * 128;
        const y = row * 128;
        g.fillStyle = '#b9bcc2';
        g.fillRect(x + 12, y + 12, 104, 104);
        const lit = rnd() < 0.2;
        g.fillStyle = lit ? '#ffd27a' : rnd() < 0.5 ? '#26384d' : '#33495f';
        g.fillRect(x + 18, y + 18, 92, 92);
        g.fillStyle = 'rgba(255,255,255,0.12)';
        g.fillRect(x + 18, y + 18, 92, 30);
      }
    }
    g.fillStyle = '#d0d0d0';
    g.fillRect(0, 124, 256, 8);
  });
}

/** Asfalt: chiziqli markazi bilan. horizontal=true bo'lsa chiziqlar u o'qi bo'ylab. */
function asphaltTexture(rnd: () => number, horizontal: boolean): THREE.CanvasTexture {
  const w = horizontal ? 512 : 128;
  const h = horizontal ? 128 : 512;
  return canvasTexture(w, h, (g) => {
    g.fillStyle = '#2a2c30';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(255,255,255,${(rnd() * 0.05).toFixed(3)})`;
      g.fillRect(rnd() * w, rnd() * h, 2, 2);
    }
    g.fillStyle = '#d9d9d9';
    if (horizontal) {
      g.fillRect(0, 8, w, 4);
      g.fillRect(0, h - 12, w, 4);
    } else {
      g.fillRect(8, 0, 4, h);
      g.fillRect(w - 12, 0, 4, h);
    }
    g.fillStyle = '#e8c85a';
    if (horizontal) {
      for (let x = 0; x < w; x += 128) g.fillRect(x, h / 2 - 3, 64, 6);
    } else {
      for (let y = 0; y < h; y += 128) g.fillRect(w / 2 - 3, y, 6, 64);
    }
  });
}

/** Bino UV: devor 4 m ga bir plitka, shunda tekstura binoning hajmiga mos cho'zilmaydi. */
function buildingGeometry(w: number, h: number, d: number): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const horizontal = Math.abs(nor.getX(i)) > 0.5 ? pos.getZ(i) : pos.getX(i);
    uv.setXY(i, horizontal / 4, (pos.getY(i) + h / 2) / 4);
  }
  uv.needsUpdate = true;
  return geo;
}

function scaleUV(geo: THREE.BufferGeometry, axis: 'x' | 'y', f: number): void {
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    if (axis === 'x') uv.setX(i, uv.getX(i) * f);
    else uv.setY(i, uv.getY(i) * f);
  }
  uv.needsUpdate = true;
}

export function buildCity(scene: THREE.Scene, rnd: () => number): CityData {
  const group = new THREE.Group();
  scene.add(group);
  const colliders: Collider[] = [];
  const parked: ParkedSpot[] = [];
  const P = PITCH;
  const R = ROAD_W;
  const B = BLOCK;
  const L = 2 * WORLD_HALF;

  const facade = facadeTexture(rnd);
  const asphaltV = asphaltTexture(rnd, false);
  const asphaltH = asphaltTexture(rnd, true);
  const roadVMat = new THREE.MeshStandardMaterial({ map: asphaltV, roughness: 0.9 });
  const roadHMat = new THREE.MeshStandardMaterial({ map: asphaltH, roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b3f46, roughness: 0.9 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x6a6d72, roughness: 0.95 });
  const parkMat = new THREE.MeshStandardMaterial({ color: 0x3f6a3a, roughness: 1 });
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x2c3138, roughness: 1 });

  // Yer osti
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  group.add(ground);

  // Yo'llar
  for (let i = -GRID_HALF; i <= GRID_HALF; i++) {
    const vGeo = new THREE.PlaneGeometry(R, L);
    scaleUV(vGeo, 'y', L / 16);
    vGeo.rotateX(-Math.PI / 2);
    const v = new THREE.Mesh(vGeo, roadVMat);
    v.position.set(i * P, 0.03, 0);
    v.receiveShadow = true;
    group.add(v);

    const hGeo = new THREE.PlaneGeometry(L, R);
    scaleUV(hGeo, 'x', L / 16);
    hGeo.rotateX(-Math.PI / 2);
    const h = new THREE.Mesh(hGeo, roadHMat);
    h.position.set(0, 0.035, i * P);
    h.receiveShadow = true;
    group.add(h);
  }

  // Ko'chaning ustunlari va palmalar uchun joylar
  const lampPositions: [number, number][] = [];
  const palmSpots: [number, number][] = [];

  // Bloklar va binolar
  for (let i = -GRID_HALF; i < GRID_HALF; i++) {
    for (let j = -GRID_HALF; j < GRID_HALF; j++) {
      const x0 = i * P + R / 2;
      const z0 = j * P + R / 2;
      const cx = x0 + B / 2;
      const cz = z0 + B / 2;
      const park = rnd() < 0.14;

      const base = new THREE.Mesh(new THREE.PlaneGeometry(B, B), park ? parkMat : concreteMat);
      base.rotation.x = -Math.PI / 2;
      base.position.set(cx, 0.02, cz);
      base.receiveShadow = true;
      group.add(base);

      lampPositions.push([x0 + 0.9, z0 + 0.9], [x0 + B - 0.9, z0 + 0.9], [x0 + 0.9, z0 + B - 0.9], [x0 + B - 0.9, z0 + B - 0.9]);

      if (park) {
        const n = 4 + Math.floor(rnd() * 4);
        for (let k = 0; k < n; k++) palmSpots.push([x0 + 8 + rnd() * (B - 16), z0 + 8 + rnd() * (B - 16)]);
        continue;
      }

      for (const ox of [-9, 9]) {
        for (const oz of [-9, 9]) {
          if (rnd() < 0.12) continue;
          const w = 10 + rnd() * 5;
          const d = 10 + rnd() * 5;
          const lx = cx + ox;
          const lz = cz + oz;
          // Markazga yaqin binolar balandroq
          const dist = Math.hypot(lx, lz);
          const scale = 1 + Math.max(0, 1 - dist / 170) * 2.2;
          let h = (8 + rnd() * rnd() * 40) * scale;
          if (rnd() < 0.06) h *= 1.8;
          h = Math.min(h, 150);

          const wall = new THREE.MeshStandardMaterial({
            map: facade,
            color: WALL_TINTS[Math.floor(rnd() * WALL_TINTS.length)],
            roughness: 0.8,
          });
          const mesh = new THREE.Mesh(buildingGeometry(w, h, d), [wall, wall, roofMat, roofMat, wall, wall]);
          mesh.position.set(lx, h / 2, lz);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          group.add(mesh);

          if (h > 30 && rnd() < 0.6) {
            const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 6, 6), roofMat);
            antenna.position.set(lx, h + 3, lz);
            antenna.castShadow = true;
            group.add(antenna);
          }

          colliders.push({ minX: lx - w / 2, maxX: lx + w / 2, minZ: lz - d / 2, maxZ: lz + d / 2 });
        }
      }
    }
  }

  // Ko'cha chiroqlari (InstancedMesh)
  const lampCount = lampPositions.length;
  const poleGeo = new THREE.CylinderGeometry(0.1, 0.14, 7, 6);
  poleGeo.translate(0, 3.5, 0);
  const headGeo = new THREE.BoxGeometry(0.7, 0.14, 0.3);
  headGeo.translate(0.25, 6.95, 0);
  const poles = new THREE.InstancedMesh(poleGeo, new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.6 }), lampCount);
  const heads = new THREE.InstancedMesh(
    headGeo,
    new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffc27a, emissiveIntensity: 1.6 }),
    lampCount,
  );
  const m = new THREE.Matrix4();
  lampPositions.forEach(([x, z], k) => {
    m.makeTranslation(x, 0, z);
    poles.setMatrixAt(k, m);
    heads.setMatrixAt(k, m);
  });
  poles.castShadow = true;
  group.add(poles, heads);

  // Palmalar
  const trunkGeo = new THREE.CylinderGeometry(0.2, 0.32, 8, 7);
  trunkGeo.translate(0, 4, 0);
  const leafGeo = new THREE.BoxGeometry(0.5, 0.05, 3.2);
  leafGeo.translate(0, 0, 1.6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4f32, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f6b35, roughness: 0.7, side: THREE.DoubleSide });
  for (const [x, z] of palmSpots) {
    const palm = new THREE.Group();
    palm.position.set(x, 0, z);
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.castShadow = true;
    palm.add(trunk);
    const crown = new THREE.Group();
    crown.position.y = 8;
    palm.add(crown);
    for (let k = 0; k < 8; k++) {
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      leaf.rotation.order = 'YXZ';
      leaf.rotation.y = k * (Math.PI / 4);
      leaf.rotation.x = 0.5 + rnd() * 0.25;
      leaf.castShadow = true;
      crown.add(leaf);
    }
    group.add(palm);
  }

  // Yo'l chetidagi avtomobillar (to'xtab turganlar)
  for (let i = -GRID_HALF; i <= GRID_HALF; i++) {
    for (let j = -GRID_HALF; j < GRID_HALF; j++) {
      for (const side of [-1, 1]) {
        if (rnd() < 0.1) {
          parked.push({
            x: i * P + side * 5.8,
            z: (j + 0.5) * P + (rnd() - 0.5) * 26,
            heading: rnd() < 0.5 ? 0 : Math.PI,
            color: CAR_COLORS[Math.floor(rnd() * CAR_COLORS.length)],
          });
        }
      }
    }
  }
  for (let j = -GRID_HALF; j <= GRID_HALF; j++) {
    for (let i = -GRID_HALF; i < GRID_HALF; i++) {
      for (const side of [-1, 1]) {
        if (rnd() < 0.1) {
          parked.push({
            x: (i + 0.5) * P + (rnd() - 0.5) * 26,
            z: j * P + side * 5.8,
            heading: rnd() < 0.5 ? Math.PI / 2 : -Math.PI / 2,
            color: CAR_COLORS[Math.floor(rnd() * CAR_COLORS.length)],
          });
        }
      }
    }
  }

  return { group, colliders, parked };
}
