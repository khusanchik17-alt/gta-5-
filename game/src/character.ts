import * as THREE from 'three';

/**
 * Protsedural (kod bilan yasalgan) odam modeli.
 * Ierarxiya: root > hips > (legs, torso > (arms, head)).
 * Tashqi model fayli talab qilinmaydi.
 */

export interface HumanoidOptions {
  skin: number;
  hair: number;
  shirt: number;
  pants: number;
  shoes: number;
  stripes: boolean; // shimdagi yon oq chiziqlar
  beard: boolean;
  chain: boolean; // bo'yindagi zanjir
}

const HIP_HEIGHT = 0.9;

function mat(color: number, roughness = 0.7, metalness = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function part(geo: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x: number, y: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

export class Humanoid {
  readonly root = new THREE.Group();
  private readonly hips = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly armL = new THREE.Group();
  private readonly armR = new THREE.Group();
  private readonly foreL = new THREE.Group();
  private readonly foreR = new THREE.Group();
  private readonly legL = new THREE.Group();
  private readonly legR = new THREE.Group();
  private readonly shinL = new THREE.Group();
  private readonly shinR = new THREE.Group();
  private phase = Math.random() * Math.PI * 2;

  constructor(o: HumanoidOptions) {
    const skin = mat(o.skin, 0.55);
    const hair = mat(o.hair, 0.85);
    const shirt = mat(o.shirt, 0.85);
    const pants = mat(o.pants, 0.8);
    const shoe = mat(o.shoes, 0.45);
    const stripe = mat(0xf4f4f4, 0.5);
    const dark = mat(0x111114, 0.6);
    const silver = mat(0xc9ccd2, 0.25, 0.9);

    // Tos va shim
    this.root.add(this.hips);
    this.hips.position.set(0, HIP_HEIGHT, 0);
    part(new THREE.BoxGeometry(0.46, 0.2, 0.27), pants, this.hips, 0, 0, 0);
    this.hips.add(this.legL, this.legR, this.torso);

    // Oyoqlar
    const buildLeg = (leg: THREE.Group, shin: THREE.Group, side: number) => {
      leg.position.set(side * 0.12, -0.02, 0);
      part(new THREE.BoxGeometry(0.2, 0.48, 0.2), pants, leg, 0, -0.24, 0);
      if (o.stripes) part(new THREE.BoxGeometry(0.012, 0.46, 0.04), stripe, leg, side * 0.101, -0.24, 0);
      leg.add(shin);
      shin.position.set(0, -0.48, 0);
      part(new THREE.BoxGeometry(0.17, 0.44, 0.17), pants, shin, 0, -0.22, 0);
      if (o.stripes) part(new THREE.BoxGeometry(0.012, 0.42, 0.04), stripe, shin, side * 0.0855, -0.22, 0);
      part(new THREE.BoxGeometry(0.2, 0.1, 0.3), shoe, shin, 0, -0.4, 0.05); // krossovka
      part(new THREE.BoxGeometry(0.21, 0.03, 0.31), dark, shin, 0, -0.45, 0.05); // taglik
    };
    buildLeg(this.legL, this.shinL, -1);
    buildLeg(this.legR, this.shinR, 1);

    // Tana
    this.torso.position.set(0, 0.1, 0);
    part(new THREE.BoxGeometry(0.5, 0.56, 0.28), shirt, this.torso, 0, 0.28, 0); // ko'krak / futbolka
    part(new THREE.BoxGeometry(0.14, 0.1, 0.14), skin, this.torso, 0, 0.58, 0); // bo'yin
    if (o.chain) {
      const chain = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.012, 6, 24), silver);
      chain.rotation.x = Math.PI / 2;
      chain.position.set(0, 0.56, 0);
      this.torso.add(chain);
    }

    // Qo'llar (yelka + tirsak)
    const buildArm = (arm: THREE.Group, fore: THREE.Group, side: number) => {
      arm.position.set(side * 0.33, 0.5, 0);
      this.torso.add(arm);
      part(new THREE.BoxGeometry(0.16, 0.32, 0.16), shirt, arm, 0, -0.16, 0);
      arm.add(fore);
      fore.position.set(0, -0.32, 0);
      part(new THREE.BoxGeometry(0.13, 0.3, 0.13), skin, fore, 0, -0.15, 0);
      part(new THREE.BoxGeometry(0.12, 0.12, 0.1), skin, fore, 0, -0.36, 0.01);
    };
    buildArm(this.armL, this.foreL, -1);
    buildArm(this.armR, this.foreR, 1);

    // Bosh
    this.torso.add(this.head);
    this.head.position.set(0, 0.6, 0);
    part(new THREE.SphereGeometry(0.12, 18, 14), skin, this.head, 0, 0.12, 0).scale.set(0.92, 1.12, 1.0);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.128, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), hair);
    cap.position.set(0, 0.12, 0);
    cap.scale.set(1, 1.05, 1.02);
    cap.castShadow = true;
    this.head.add(cap);
    if (o.beard) part(new THREE.BoxGeometry(0.2, 0.1, 0.12), hair, this.head, 0, 0.03, 0.07);
    const eyeGeo = new THREE.SphereGeometry(0.014, 6, 4);
    part(eyeGeo, dark, this.head, -0.045, 0.14, 0.105);
    part(eyeGeo, dark, this.head, 0.045, 0.14, 0.105);
  }

  /**
   * Poza: yurish/yugurish (speed bo'yicha), sakrash (airborne), turish (idle).
   * time — umumiy vaqt (nafas olish uchun).
   */
  update(dt: number, speed: number, airborne: boolean, time: number): void {
    const moving = !airborne && speed > 0.15;
    const a = Math.min(speed / 7, 1);
    if (moving) this.phase += dt * (2.2 + speed * 0.85);
    const s = Math.sin(this.phase);
    const amp = moving ? 0.22 + 0.55 * a : 0;
    const knee = moving ? 0.1 + 0.6 * a : 0;

    let legLt = 0;
    let legRt = 0;
    let shinLt = 0.05;
    let shinRt = 0.05;
    let armLt = 0.04;
    let armRt = 0.04;
    let foreT = -0.2;
    let torsoT = 0;
    let hipsY = HIP_HEIGHT;

    if (airborne) {
      legLt = -0.7;
      legRt = -0.4;
      shinLt = 0.9;
      shinRt = 0.8;
      armLt = -2.5;
      armRt = -2.5;
      foreT = -0.3;
    } else if (moving) {
      legLt = s * amp;
      legRt = -s * amp;
      shinLt = knee * Math.max(0, s);
      shinRt = knee * Math.max(0, -s);
      armLt = -s * amp * 0.9;
      armRt = s * amp * 0.9;
      foreT = -0.25 - 0.5 * a;
      torsoT = 0.04 + 0.1 * a;
      hipsY = HIP_HEIGHT + Math.abs(s) * 0.035 * a;
    } else {
      const br = Math.sin(time * 2.0);
      armLt = 0.04 + br * 0.015;
      armRt = 0.04 - br * 0.015;
    }

    const k = 1 - Math.exp(-dt * 14);
    const ease = (obj: THREE.Object3D, v: number) => {
      obj.rotation.x += (v - obj.rotation.x) * k;
    };
    ease(this.legL, legLt);
    ease(this.legR, legRt);
    ease(this.shinL, shinLt);
    ease(this.shinR, shinRt);
    ease(this.armL, armLt);
    ease(this.armR, armRt);
    ease(this.foreL, foreT);
    ease(this.foreR, foreT);
    ease(this.torso, torsoT);
    this.hips.position.y += (hipsY - this.hips.position.y) * k;
  }
}
