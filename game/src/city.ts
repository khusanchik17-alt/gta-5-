import * as THREE from 'three';

// ---- Shahar geometriyasi (original shahar: Tshkent City) ---------------------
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

export type Signal = 'green' | 'yellow' | 'red';

export interface CityData {
  group: THREE.Group;
  colliders: Collider[];
  parked: ParkedSpot[];
  lampHeadMat: THREE.MeshStandardMaterial;
  setSignals: (zState: Signal, xState: Signal) => void;
}

const SIGNAL_CYCLE = 20; // sekund: z-yo'nalish 0-10, x-yo'nalish 10-20

/** Yo'nalish (x yoki z) bo'yicha svetofor holati. Vaqt — o'yin soati (sekund). */
export function signalState(axis: 'x' | 'z', time: number): Signal {
  const p = time % SIGNAL_CYCLE;
  if (axis === 'z') return p < 8 ? 'green' : p < 10 ? 'yellow' : 'red';
  return p < 10 ? 'red' : p < 18 ? 'green' : p < 20 ? 'yellow' : 'red';
}

const SIGNAL_COLOR: Record<Signal, THREE.Color> = {
  green: new THREE.Color(0x39ff6a),
  yellow: new THREE.Color(0xffc83a),
  red: new THREE.Color(0xff3d3d),
};
/** Tabiiy ko'rinishdagi daraxt tojii: sferani notekis qilib siqish. */
function blobGeometry(r: number, detail: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k);
    const y = p.getY(k);
    const z = p.getZ(k);
    const n = 1 + 0.16 * Math.sin(x * 3.1 + y * 1.7) * Math.cos(z * 2.3 - y * 2.9) + 0.08 * Math.sin(y * 5.3 + z * 4.1);
    p.setXYZ(k, x * n, y * n * 0.9, z * n);
  }
  g.computeVertexNormals();
  return g.translate(0, 3.1, 0);
}

const CONTAINER_COLORS = [0xc0392b, 0x2e86c1, 0xf39c12, 0x27ae60, 0xecf0f1];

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

  // Do'kon yozuvlari (original nomlar, neon ranglar)
  const SIGNS: [string, string][] = [
    ['NOVA CAFE', '#ff5a3c'],
    ['BAY ELECTRONICS', '#3cc8ff'],
    ['SUNSET HOTEL', '#ffcc33'],
    ['HARBOR BANK', '#7dff8a'],
    ['MARKET 24', '#ff8ad8'],
    ['CITY PHARMA', '#5ee0ff'],
    ['SKY GYM', '#ffe066'],
    ['PIER PIZZA', '#ff6f91'],
  ];
  const signMats = SIGNS.map(
    ([word, color]) =>
      new THREE.MeshBasicMaterial({
        map: canvasTexture(512, 128, (g) => {
          g.fillStyle = '#14161b';
          g.fillRect(0, 0, 512, 128);
          g.strokeStyle = color;
          g.lineWidth = 6;
          g.strokeRect(8, 8, 496, 112);
          g.fillStyle = color;
          g.font = 'bold 56px Arial';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(word, 256, 68);
        }),
        toneMapped: false,
      }),
  );
  const hvacGeo = new THREE.BoxGeometry(2.4, 1.0, 1.8);
  const doorGeo = new THREE.BoxGeometry(1.1, 2.3, 0.1);
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.6 });
  const frameGeo = new THREE.BoxGeometry(1.45, 2.5, 0.12);
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xbfb8aa, roughness: 0.9 });
  const knobGeo = new THREE.SphereGeometry(0.06, 8, 6);
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.8, roughness: 0.3 });
  const awningGeo = new THREE.BoxGeometry(2.6, 0.08, 1.1);
  const awningMats = [0x1f4e9c, 0xb3262b, 0x2f7d4f, 0xd9a21b].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }),
  );
  const shopGeo = new THREE.BoxGeometry(2.2, 2.2, 0.08);
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x20303f,
    roughness: 0.1,
    metalness: 0.3,
    emissive: 0x3a2a14,
    emissiveIntensity: 0.6,
  });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.5, metalness: 0.6 });
  const planterMat = new THREE.MeshStandardMaterial({ color: 0x2f6b35, roughness: 0.9 });
  const planterPotMat = new THREE.MeshStandardMaterial({ color: 0x8a5a3c, roughness: 0.8 });
  const balconyMat = new THREE.MeshStandardMaterial({ color: 0xc8c8c8, roughness: 0.8 });
  const tileRoofMat = new THREE.MeshStandardMaterial({ color: 0xa0522d, roughness: 0.85 });
  const landmarkWhiteMat = new THREE.MeshStandardMaterial({ color: 0xefeee9, roughness: 0.7 });
  const landmarkDomeMat = new THREE.MeshStandardMaterial({ color: 0x2a9fae, metalness: 0.3, roughness: 0.4 });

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

      // Markaziy blok: yodgorlik (oq baza, turkuaz gumbaz, to'rtta minora)
      if (i === 0 && j === 0) {
        const lmBase = new THREE.Mesh(new THREE.BoxGeometry(40, 12, 40), landmarkWhiteMat);
        lmBase.position.set(cx, 6, cz);
        lmBase.castShadow = true;
        lmBase.receiveShadow = true;
        group.add(lmBase);
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(14, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
          landmarkDomeMat,
        );
        dome.position.set(cx, 12, cz);
        dome.castShadow = true;
        group.add(dome);
        for (const sx of [-18, 18]) {
          for (const sz of [-18, 18]) {
            const mn = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 36, 10), landmarkWhiteMat);
            mn.position.set(cx + sx, 18, cz + sz);
            mn.castShadow = true;
            group.add(mn);
          }
        }
        colliders.push({ minX: cx - 20, maxX: cx + 20, minZ: cz - 20, maxZ: cz + 20 });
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
          // Hududlar: g'arb — port, sharq — turar joy, qolgani — markaz
          const district = i <= -3 ? 'harbor' : i >= 3 ? 'residential' : 'downtown';
          if (district === 'harbor' && rnd() < 0.45) {
            // Konteyner hovlisi
            const n = 3 + Math.floor(rnd() * 4);
            for (let k = 0; k < n; k++) {
              const horiz = rnd() < 0.5;
              const sx = horiz ? 6 : 2.6;
              const sz = horiz ? 2.6 : 6;
              const bx = lx - w / 2 + sx / 2 + rnd() * Math.max(0, w - sx);
              const bz = lz - d / 2 + sz / 2 + rnd() * Math.max(0, d - sz);
              const box = new THREE.Mesh(
                new THREE.BoxGeometry(sx, 2.6, sz),
                new THREE.MeshStandardMaterial({
                  color: CONTAINER_COLORS[Math.floor(rnd() * CONTAINER_COLORS.length)],
                  roughness: 0.7,
                }),
              );
              box.position.set(bx, 1.3, bz);
              box.castShadow = true;
              box.receiveShadow = true;
              group.add(box);
              colliders.push({ minX: bx - sx / 2, maxX: bx + sx / 2, minZ: bz - sz / 2, maxZ: bz + sz / 2 });
            }
            continue;
          }
          const dist = Math.hypot(lx, lz);
          // Markazga yaqin binolar balandroq
          const scale = 1 + Math.max(0, 1 - dist / 170) * 2.2;
          let h: number;
          if (district === 'harbor') h = 5 + rnd() * 9;
          else if (district === 'residential') h = 3.8 + rnd() * 2.2; // mahalla uylari
          else {
            h = (8 + rnd() * rnd() * 40) * scale;
            if (rnd() < 0.06) h *= 1.8;
          }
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

          // Mahalla uylari: terrakota to'rt qiyali tom
          if (district === 'residential') {
            const roofGeo = new THREE.ConeGeometry(1, 2.4, 4);
            roofGeo.rotateY(Math.PI / 4);
            const roof = new THREE.Mesh(roofGeo, tileRoofMat);
            roof.scale.set(w / 2 / 0.7071, 1, d / 2 / 0.7071);
            roof.position.set(lx, h + 1.2, lz);
            roof.castShadow = true;
            group.add(roof);
          }

          // Ko'cha fasadi: eshik ramkasi, eshik, tutqich, tent, do'kon oynasi
          const fx = lx + (rnd() - 0.5) * w * 0.3;
          const fz = lz + d / 2;
          const frame = new THREE.Mesh(frameGeo, stoneMat);
          frame.position.set(fx, 1.25, fz + 0.04);
          group.add(frame);
          const door = new THREE.Mesh(doorGeo, doorMat);
          door.position.set(fx, 1.15, fz + 0.1);
          group.add(door);
          const knob = new THREE.Mesh(knobGeo, brassMat);
          knob.position.set(fx + 0.4, 1.1, fz + 0.18);
          group.add(knob);
          const awning = new THREE.Mesh(awningGeo, awningMats[Math.floor(rnd() * awningMats.length)]);
          awning.position.set(fx, 2.95, fz + 0.5);
          awning.rotation.x = -0.25;
          awning.castShadow = true;
          group.add(awning);
          if (w > 11) {
            const shopX = fx + (fx - lx > 0 ? -2.9 : 2.9);
            const shop = new THREE.Mesh(shopGeo, glassMat);
            shop.position.set(shopX, 1.2, fz + 0.04);
            group.add(shop);
          }

          // Balkonlar (baland binolarda): plita, tepa panjara va tayanchlar
          if (h > 25) {
            const floors = Math.min(4, Math.floor(h / 8));
            for (let f = 1; f <= floors; f++) {
              if (rnd() < 0.5) continue;
              const by = 4 + f * 7;
              if (by > h - 2) break;
              const bw = w * 0.6;
              const slab = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.18, 1.4), balconyMat);
              slab.position.set(lx, by, fz + 0.7);
              slab.castShadow = true;
              group.add(slab);
              const top = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.07, 0.07), railMat);
              top.position.set(lx, by + 0.9, fz + 1.36);
              group.add(top);
              for (const px of [-bw / 2, bw / 2]) {
                const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.9, 0.06), railMat);
                post.position.set(lx + px, by + 0.45, fz + 1.36);
                group.add(post);
              }
              // Gulli tuvak va yashil o'simlik
              const pot = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.8, 0.3, 0.4), planterPotMat);
              pot.position.set(lx, by + 0.24, fz + 1.2);
              group.add(pot);
              const plant = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.8, 0.35, 0.36), planterMat);
              plant.position.set(lx, by + 0.6, fz + 1.2);
              group.add(plant);
            }
          }

          // Do'kon yozuvi (binoning bir tomonida, ko'chaga qaragan)
          if (h > 10 && rnd() < 0.4) {
            const face = Math.floor(rnd() * 4);
            const signMat = signMats[Math.floor(rnd() * signMats.length)];
            const sy = 4.2;
            const sideLen = face < 2 ? w : d;
            const sw = sideLen * 0.6;
            const sign = new THREE.Mesh(new THREE.PlaneGeometry(sw, 1.1), signMat);
            const off = 0.06;
            if (face === 0) sign.position.set(lx, sy, lz + d / 2 + off);
            else if (face === 1) sign.position.set(lx, sy, lz - d / 2 - off);
            else if (face === 2) sign.position.set(lx + w / 2 + off, sy, lz);
            else sign.position.set(lx - w / 2 - off, sy, lz);
            sign.rotation.y = [0, Math.PI, Math.PI / 2, -Math.PI / 2][face];
            group.add(sign);
          }

          // Tom uskunalari (ventilyatsiya bloklari)
          if (rnd() < 0.5) {
            const hv = new THREE.Mesh(hvacGeo, roofMat);
            hv.position.set(lx + (rnd() - 0.5) * w * 0.4, h + 0.5, lz + (rnd() - 0.5) * d * 0.4);
            hv.castShadow = true;
            group.add(hv);
          }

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
  const lampHeadMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffc27a, emissiveIntensity: 1.6 });
  const heads = new THREE.InstancedMesh(headGeo, lampHeadMat, lampCount);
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

  // Ko'chadagi daraxtlar (har blokning g'arbiy tomonida)
  const treeCount = (GRID_HALF * 2) * (GRID_HALF * 2) * 2;
  const trunkInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.12, 0.16, 2.6, 6).translate(0, 1.3, 0),
    new THREE.MeshStandardMaterial({ color: 0x5a4330, roughness: 0.95 }),
    treeCount,
  );
  const canopyInst = new THREE.InstancedMesh(
    blobGeometry(0.95, 2),
    new THREE.MeshStandardMaterial({ color: 0x3f7a3c, roughness: 0.9, flatShading: true }),
    treeCount,
  );
  const dummy = new THREE.Object3D();
  let tk = 0;
  for (let i = -GRID_HALF; i < GRID_HALF; i++) {
    for (let j = -GRID_HALF; j < GRID_HALF; j++) {
      const x0 = i * P + R / 2;
      const z0 = j * P + R / 2;
      for (const tz of [0.3, 0.7]) {
        const sc = 0.85 + rnd() * 0.35;
        dummy.position.set(x0 + 1.0, 0, z0 + B * tz);
        dummy.rotation.set(0, rnd() * Math.PI * 2, 0);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(tk, dummy.matrix);
        canopyInst.setMatrixAt(tk, dummy.matrix);
        tk++;
      }
    }
  }
  trunkInst.count = tk;
  canopyInst.count = tk;
  trunkInst.castShadow = true;
  canopyInst.castShadow = true;
  group.add(trunkInst, canopyInst);

  // Svetofor boshlari: lampa ustunlarida. (+x burchaklar z-yo'nalishni, -x burchaklar x-yo'nalishni ko'rsatadi)
  const sigCount = (2 * GRID_HALF + 1) ** 2 * 8;
  const signalHeads = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.42, 0.95, 0.42),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    sigCount,
  );
  const sigIsZ: boolean[] = [];
  let sg = 0;
  // Har chorrahaning 4 burchagi lampa ustunida; har burchakda ikki bosh:
  // yuqorida z-yo'nalish, pastda x-yo'nalish uchun.
  for (let i = -GRID_HALF; i <= GRID_HALF; i++) {
    for (let j = -GRID_HALF; j <= GRID_HALF; j++) {
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          dummy.position.set(i * P + sx * 7.9, 5.3, j * P + sz * 7.9);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          signalHeads.setMatrixAt(sg, dummy.matrix);
          sigIsZ.push(true);
          sg++;
          dummy.position.set(i * P + sx * 7.9, 4.5, j * P + sz * 7.9);
          dummy.updateMatrix();
          signalHeads.setMatrixAt(sg, dummy.matrix);
          sigIsZ.push(false);
          sg++;
        }
      }
    }
  }
  let lastZ: Signal | '' = '';
  let lastX: Signal | '' = '';
  const setSignals = (zState: Signal, xState: Signal): void => {
    if (zState === lastZ && xState === lastX) return;
    lastZ = zState;
    lastX = xState;
    for (let k = 0; k < sigCount; k++) {
      signalHeads.setColorAt(k, SIGNAL_COLOR[sigIsZ[k] ? zState : xState]);
    }
    if (signalHeads.instanceColor) signalHeads.instanceColor.needsUpdate = true;
  };
  setSignals('red', 'red');
  group.add(signalHeads);

  // Zebra chiziqlari: har bir chorrahada 4 ta yo'nalish
  const stripeCount = (2 * GRID_HALF + 1) ** 2 * 2 * 9;
  const zebraZ = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xe9e9e9, roughness: 0.8 }),
    stripeCount,
  );
  const zebraX = new THREE.InstancedMesh(zebraZ.geometry, zebraZ.material, stripeCount);
  let zk = 0;
  let xk = 0;
  const off = R / 2 + 2.5;
  for (let i = -GRID_HALF; i <= GRID_HALF; i++) {
    for (let j = -GRID_HALF; j <= GRID_HALF; j++) {
      for (const side of [-1, 1]) {
        for (let k = 0; k < 9; k++) {
          // Vertikal yo'lni kesuvchi chiziqlar
          dummy.position.set(i * P - 6 + k * 1.5, 0.045, j * P + side * off);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(0.8, 0.02, 3.0);
          dummy.updateMatrix();
          zebraZ.setMatrixAt(zk++, dummy.matrix);
          // Gorizontal yo'lni kesuvchi chiziqlar
          dummy.position.set(i * P + side * off, 0.045, j * P - 6 + k * 1.5);
          dummy.scale.set(3.0, 0.02, 0.8);
          dummy.updateMatrix();
          zebraX.setMatrixAt(xk++, dummy.matrix);
        }
      }
    }
  }
  zebraZ.count = zk;
  zebraX.count = xk;
  group.add(zebraZ, zebraX);

  // Ko'rfaz: shaharning g'arbiy chetidan keyin suv
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x2b5f7a, roughness: 0.2, metalness: 0.1 });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1000, 4000), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(-WORLD_HALF - 8 - 500, 0.01, 0);
  water.receiveShadow = true;
  group.add(water);
  colliders.push({ minX: -WORLD_HALF - 1000, maxX: -WORLD_HALF - 6, minZ: -4000, maxZ: 4000 });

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

  return { group, colliders, parked, lampHeadMat, setSignals };
}
