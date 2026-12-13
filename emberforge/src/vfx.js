// Lightweight particle / spell effects built from sprites and simple meshes.
import * as THREE from 'three';

function canvasTex(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export const TEX = {};
export function initTex() {
  if (TEX.glow) return;
  TEX.glow = canvasTex(64, (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.8)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, s, s);
  });
  TEX.spark = canvasTex(64, (g, s) => {
    g.translate(s / 2, s / 2);
    const r = g.createRadialGradient(0, 0, 0, 0, 0, s / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, rr = i % 2 ? s * 0.12 : s * 0.5; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.fill();
  });
  TEX.ring = canvasTex(128, (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, s * 0.3, s / 2, s / 2, s / 2);
    r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.75, 'rgba(255,255,255,0.9)'); r.addColorStop(0.85, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, s, s);
  });
  TEX.rune = canvasTex(256, (g, s) => {
    g.translate(s / 2, s / 2); g.strokeStyle = '#fff'; g.lineWidth = 5;
    g.beginPath(); g.arc(0, 0, s * 0.46, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.arc(0, 0, s * 0.36, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(a) * s * 0.36, Math.sin(a) * s * 0.36); g.lineTo(Math.cos(a + 2.094) * s * 0.36, Math.sin(a + 2.094) * s * 0.36); g.stroke(); }
    g.font = 'bold 22px serif'; g.fillStyle = '#fff'; g.textAlign = 'center';
    for (let i = 0; i < 12; i++) { g.save(); g.rotate((i / 12) * Math.PI * 2); g.fillText('ᚱᚢᚾᛖᛋᛏ'[i % 6], 0, -s * 0.39); g.restore(); }
  });
  TEX.slash = canvasTex(128, (g, s) => {
    const r = g.createLinearGradient(0, 0, s, 0); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.7, 'rgba(255,255,255,0.9)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.beginPath(); g.ellipse(s / 2, s / 2, s / 2, s * 0.12, 0, 0, Math.PI * 2); g.fill();
  });
}

export class VFX {
  constructor(scene) {
    initTex();
    this.scene = scene;
    this.items = [];
    this.pool = [];
  }
  sprite(tex, color, size, pos) {
    const m = new THREE.SpriteMaterial({ map: tex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const s = new THREE.Sprite(m);
    s.scale.setScalar(size);
    s.position.copy(pos);
    this.scene.add(s);
    return s;
  }
  add(obj, life, update) { this.items.push({ obj, life, t: 0, update }); }
  burst(pos, color, n = 12, size = 0.5, speed = 4, up = 2) {
    for (let i = 0; i < n; i++) {
      const s = this.sprite(i % 3 ? TEX.glow : TEX.spark, color, size * (0.6 + Math.random() * 0.8), pos);
      const v = new THREE.Vector3((Math.random() - 0.5) * speed, Math.random() * up + 0.5, (Math.random() - 0.5) * speed);
      this.add(s, 0.45 + Math.random() * 0.35, (o, t, k) => { o.position.addScaledVector(v, t); v.y -= 6 * t; o.material.opacity = 1 - k; });
    }
  }
  ring(pos, color, radius = 3, life = 0.5, tex = TEX.ring, rise = 0) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.position.copy(pos); m.position.y += 0.06;
    this.scene.add(m);
    this.add(m, life, (o, t, k) => { const s = radius * 2 * (0.25 + 0.75 * Math.sqrt(k)); o.scale.set(s, s, s); o.material.opacity = 1 - k * k; o.position.y += rise * t; o.rotation.z += t * 1.5; });
  }
  rune(pos, color, radius = 3, life = 1.2) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), new THREE.MeshBasicMaterial({ map: TEX.rune, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.rotation.x = -Math.PI / 2; m.position.copy(pos); m.position.y += 0.08;
    this.scene.add(m);
    this.add(m, life, (o, t, k) => { o.rotation.z += t * 1.2; o.material.opacity = k < 0.2 ? k * 5 : 1 - (k - 0.2) / 0.8; });
  }
  pillar(pos, color, h = 8, life = 0.9, r = 0.8) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.4, h, 16, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.position.copy(pos); m.position.y += h / 2;
    this.scene.add(m);
    this.add(m, life, (o, t, k) => { o.material.opacity = (1 - k) * 0.7; o.scale.x = o.scale.z = 1 + k * 0.6; });
  }
  slash(pos, yaw, color, size = 2.6) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: TEX.slash, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.position.copy(pos); m.position.y += 1.1;
    m.rotation.set(-0.3, yaw, Math.random() - 0.5);
    this.scene.add(m);
    this.add(m, 0.22, (o, t, k) => { o.material.opacity = 1 - k; o.rotation.z += t * 9; });
  }
  projectile(from, to, color, size, speed, onHit, kind = 'orb') {
    const s = this.sprite(TEX.glow, color, size, from);
    const trail = [];
    const p = { s, to, speed, onHit, done: false };
    this.add(s, 6, (o, t) => {
      if (p.done) return;
      const target = typeof to === 'function' ? to() : to;
      const d = new THREE.Vector3().subVectors(target, o.position);
      const dist = d.length();
      if (dist < speed * t + 0.2) { p.done = true; o.material.opacity = 0; onHit && onHit(); this.burst(target, color, 6, size * 0.8, 3, 1.5); return true; }
      o.position.addScaledVector(d.normalize(), speed * t);
      if (Math.random() < 0.7) { const tr = this.sprite(TEX.glow, color, size * 0.6, o.position); this.add(tr, 0.25, (oo, tt, kk) => { oo.material.opacity = 0.7 * (1 - kk); oo.scale.setScalar(size * 0.6 * (1 - kk)); }); trail.push(tr); }
      return false;
    });
    void kind;
  }
  meteor(target, color, delay = 0.7, onHit, size = 2.2) {
    const start = target.clone().add(new THREE.Vector3(-4, 16, -3));
    const s = this.sprite(TEX.glow, color, size, start);
    this.rune(target, color, 3.2, delay + 0.4);
    this.add(s, delay, (o, t, k) => {
      o.position.lerpVectors(start, target, k * k);
      if (Math.random() < 0.8) { const tr = this.sprite(TEX.glow, color, size * 0.7, o.position); this.add(tr, 0.35, (oo, tt, kk) => { oo.material.opacity = 1 - kk; }); }
      if (k >= 0.999) { onHit && onHit(); this.burst(target, color, 26, 0.9, 9, 5); this.ring(target, color, 5, 0.6); this.pillar(target, color, 6, 0.5, 1.6); }
    });
  }
  rain(center, color, radius, hits, onHit) {
    for (let i = 0; i < hits; i++) {
      (this.later || ((d, f) => setTimeout(f, d * 1000)))(i * 0.42, () => {
        for (let j = 0; j < 7; j++) {
          const p = center.clone().add(new THREE.Vector3((Math.random() - 0.5) * radius * 1.6, 0, (Math.random() - 0.5) * radius * 1.6));
          const s = this.sprite(TEX.glow, color, 0.7, p.clone().add(new THREE.Vector3(0, 9 + Math.random() * 3, 0)));
          const v = 22 + Math.random() * 6;
          this.add(s, 0.6, (o, t) => { o.position.y -= v * t; if (o.position.y <= 0.2) { o.material.opacity = 0; } });
        }
        this.ring(center, color, radius, 0.4);
        onHit && onHit(i);
      });
    }
  }
  float(pos, color) { // level-up sparkles
    for (let i = 0; i < 30; i++) {
      const p = pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.6, Math.random() * 0.5, (Math.random() - 0.5) * 1.6));
      const s = this.sprite(TEX.spark, color, 0.35 + Math.random() * 0.3, p);
      const v = 1.5 + Math.random() * 2.5;
      this.add(s, 1.2 + Math.random() * 0.6, (o, t, k) => { o.position.y += v * t; o.material.opacity = 1 - k; });
    }
  }
  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t += dt;
      const k = Math.min(1, it.t / it.life);
      const end = it.update ? it.update(it.obj, dt, k) : false;
      if (k >= 1 || end === true) {
        this.scene.remove(it.obj);
        it.obj.material?.dispose?.();
        if (it.obj.geometry && !it.obj.isSprite) it.obj.geometry.dispose();
        this.items.splice(i, 1);
      }
    }
  }
  clear() { for (const it of this.items) this.scene.remove(it.obj); this.items = []; }
}
