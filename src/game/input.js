// Touch pads, keyboard and optional tilt steering.
export class Input {
  constructor() {
    this.left = false; this.right = false; this.gas = false; this.brake = false; this.nitro = false;
    this.tilt = false; this.tiltSteer = 0;
    this.keys = new Set();
    this._kd = (e) => { this.keys.add(e.code); if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault(); };
    this._ku = (e) => this.keys.delete(e.code);
    this._or = (e) => {
      if (!this.tilt) return;
      const ang = (screen.orientation && screen.orientation.angle) ?? window.orientation ?? 90;
      const b = e.beta || 0; // in landscape, beta is the "steering wheel" axis
      const dir = ang === -90 || ang === 270 ? -1 : 1;
      this.tiltSteer = Math.max(-1, Math.min(1, (b * dir) / 22));
    };
    window.addEventListener('keydown', this._kd);
    window.addEventListener('keyup', this._ku);
    window.addEventListener('deviceorientation', this._or);
  }
  static async requestTilt() {
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        const r = await DeviceOrientationEvent.requestPermission();
        return r === 'granted';
      }
      return 'DeviceOrientationEvent' in window;
    } catch { return false; }
  }
  bindPad(el, prop) {
    const on = (e) => { e.preventDefault(); this[prop] = true; el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch { /* */ } if (navigator.vibrate) navigator.vibrate(4); };
    const off = (e) => { e.preventDefault(); this[prop] = false; el.classList.remove('on'); };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('lostpointercapture', off);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  get steer() {
    const k = this.keys;
    let s = 0;
    if (this.left || k.has('ArrowLeft') || k.has('KeyA')) s += 1;
    if (this.right || k.has('ArrowRight') || k.has('KeyD')) s -= 1;
    if (this.tilt && s === 0) s = -this.tiltSteer;
    return s;
  }
  get throttle() { return this.gas || this.keys.has('ArrowUp') || this.keys.has('KeyW') ? 1 : 0; }
  get braking() { return this.brake || this.keys.has('ArrowDown') || this.keys.has('KeyS') ? 1 : 0; }
  get boost() { return this.nitro || this.keys.has('Space') || this.keys.has('ShiftLeft'); }
  reset() { this.left = this.right = this.gas = this.brake = this.nitro = false; }
  dispose() {
    window.removeEventListener('keydown', this._kd);
    window.removeEventListener('keyup', this._ku);
    window.removeEventListener('deviceorientation', this._or);
  }
}
