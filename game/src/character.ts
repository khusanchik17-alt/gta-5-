import * as THREE from 'three';
import { createHumanoid, Locomotion } from 'anima3d';
import type { HairStyle } from 'anima3d';

/**
 * Odam personaji: anima3d (MIT) bilan — model fayli yo'q, skelet, kiyim va
 * yurish/yugurish animatsiyalari kod orqali hosil qilinadi.
 * Rig old tomoni +Z (three.js uchun root.rotation.y = atan2(vx, vz) mos).
 */

export interface HumanoidLook {
  seed: number;
  height?: number;
  skin?: number;
  hair?: number;
  top?: number; // ko'ylak rangi
  bottom?: number; // shim rangi
  hairStyle?: HairStyle;
}

export class Humanoid {
  readonly root: THREE.Group;
  private readonly loco: Locomotion;

  constructor(look: HumanoidLook) {
    const colors: { skin?: number; hair?: number; top?: number; bottom?: number } = {};
    if (look.skin !== undefined) colors.skin = look.skin;
    if (look.hair !== undefined) colors.hair = look.hair;
    if (look.top !== undefined) colors.top = look.top;
    if (look.bottom !== undefined) colors.bottom = look.bottom;

    const rig = createHumanoid({
      seed: look.seed,
      height: look.height ?? 1.8,
      outfit: { top: 'shirt', bottom: 'pants', sleeves: 'short', collar: true, belt: false },
      colors,
      accessories: 'none',
      hair: { style: look.hairStyle ?? 'cap', color: look.hair },
    });
    rig.object.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    this.root = rig.object;
    this.loco = new Locomotion(rig);
  }

  /** Tezlik (m/s) asosida idle ↔ yurish ↔ yugurish aralashtiriladi. */
  update(dt: number, speed: number, _airborne: boolean, _time: number): void {
    this.loco.update(dt, speed);
  }
}
