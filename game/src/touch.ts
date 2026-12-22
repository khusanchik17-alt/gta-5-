// Sensorli ekran (telefon/planshet) boshqaruvi: chap tomonda joystick,
// o'ng tomonda yugurish, sakrash va kirish/chiqish tugmalari, ekranni surib kamerani aylantirish.

export const isTouchDevice: boolean =
  typeof window !== 'undefined' &&
  (window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window || navigator.maxTouchPoints > 0);

/** Joriy sensorli holat. x: chapga(-1)..o'ngga(+1), y: orqaga(-1)..oldinga(+1). */
export const touch = {
  x: 0,
  y: 0,
  run: false,
  lookDx: 0,
  lookDy: 0,
};

export interface TouchHandlers {
  onJump: () => void;
  onAction: () => void;
  onStart: () => void;
}

export function setupTouch(canvas: HTMLCanvasElement, handlers: TouchHandlers): void {
  if (!isTouchDevice) return;
  document.body.classList.add('touch');

  const root = document.createElement('div');
  root.id = 'touch';
  root.innerHTML = `
    <div id="stick"><div id="knob"></div></div>
    <div id="btns">
      <button id="btnRun" class="tb">KOʻP</button>
      <button id="btnAct" class="tb">E</button>
      <button id="btnJump" class="tb big">SAKRASH</button>
    </div>`;
  document.body.appendChild(root);

  // ---- joystick
  const stick = root.querySelector('#stick') as HTMLElement;
  const knob = root.querySelector('#knob') as HTMLElement;
  const R = 60;
  let stickId = -1;
  const setKnob = (dx: number, dy: number): void => {
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  stick.addEventListener('pointerdown', (e) => {
    stickId = e.pointerId;
    stick.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  stick.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stickId) return;
    const r = stick.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const len = Math.hypot(dx, dy);
    if (len > R) {
      dx = (dx / len) * R;
      dy = (dy / len) * R;
    }
    setKnob(dx, dy);
    touch.x = dx / R;
    touch.y = -dy / R;
  });
  const endStick = (e: PointerEvent): void => {
    if (e.pointerId !== stickId) return;
    stickId = -1;
    setKnob(0, 0);
    touch.x = 0;
    touch.y = 0;
  };
  stick.addEventListener('pointerup', endStick);
  stick.addEventListener('pointercancel', endStick);

  // ---- tugmalar
  const btn = (id: string, down: () => void, up?: () => void): void => {
    const el = root.querySelector(id) as HTMLElement;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      down();
    });
    if (up) {
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
    }
  };
  btn('#btnRun', () => (touch.run = true), () => (touch.run = false));
  btn('#btnAct', () => handlers.onAction());
  btn('#btnJump', () => handlers.onJump());

  // ---- kamera: canvas bo'ylab surish (tugmalar va joystick ustidan emas)
  let lookId = -1;
  let lx = 0;
  let ly = 0;
  canvas.addEventListener('pointerdown', (e) => {
    if (lookId !== -1) return;
    lookId = e.pointerId;
    lx = e.clientX;
    ly = e.clientY;
    handlers.onStart();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== lookId) return;
    touch.lookDx += e.clientX - lx;
    touch.lookDy += e.clientY - ly;
    lx = e.clientX;
    ly = e.clientY;
  });
  const endLook = (e: PointerEvent): void => {
    if (e.pointerId === lookId) lookId = -1;
  };
  canvas.addEventListener('pointerup', endLook);
  canvas.addEventListener('pointercancel', endLook);
}
