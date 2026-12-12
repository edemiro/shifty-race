// A race: track + environment + 6 cars, arcade physics, AI, camera, HUD.
import * as THREE from 'three';
import { CARS, CAR_BY_ID, perf } from '../data/cars.js';
import { buildTrack, ROAD_W, SIDEWALK } from './track.js';
import { setupEnvironment } from '../render/env.js';
import { buildCar } from '../render/carModel.js';
import { EngineSound, beep, thump } from './audio.js';

const G = 9.81;
const KMH = 3.6;
export const LAPS = 2;
const AI_NAMES = ['Kerem', 'Defne', 'Mert', 'Zeynep', 'Emre', 'Elif', 'Can', 'Selin', 'Burak', 'Ayşe'];

function makeState(car, p, model) {
  return {
    car, p, model,
    x: 0, z: 0, yaw: 0, v: 0, drift: 0, steer: 0, idx: 0,
    lap: 0, d: 0, prog: 0, finished: false, finishTime: 0,
    nitro: 1, boosting: false, slip: 0, bump: 0, pitch: 0, roll: 0,
    lapStart: 0, bestLap: Infinity, lastD: 0, gear: 1, rpm: 0,
    ai: null, name: 'You', hitCooldown: 0,
  };
}

export class Race {
  constructor({ renderer, district, time, carId, carSave, quality, input, hud, settings, onFinish }) {
    this.renderer = renderer;
    this.district = district;
    this.time = time;
    this.input = input;
    this.hud = hud;
    this.settings = settings;
    this.onFinish = onFinish;
    this.scene = new THREE.Scene();
    this.track = buildTrack(district, time, quality);
    this.scene.add(this.track.group);
    this.env = setupEnvironment(renderer, this.scene, time, { shadowRes: quality === 'high' ? 2048 : 1024 });
    this.night = this.env.night >= 1;
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.3, 7000);
    this.camMode = settings.camera || 0;
    this.t = 0;
    this.state = 'countdown';
    this.countdown = 3.6;
    this.raceTime = 0;
    this.cars = [];

    // ---- player
    const pc = CAR_BY_ID[carId];
    const pp = perf(pc, carSave.up);
    const pm = buildCar(pc, { paint: carSave.paint, rim: carSave.rim, livery: carSave.livery !== false });
    const player = makeState(pc, pp, pm);
    player.isPlayer = true;
    this.player = player;

    // ---- rivals: similar performance class
    const pool = CARS.filter((c) => c.id !== carId);
    const shuffled = pool.sort(() => Math.random() - 0.5).slice(0, 5);
    const names = AI_NAMES.slice().sort(() => Math.random() - 0.5);
    const rivals = shuffled.map((c, i) => {
      const base = perf(c, {});
      // scale rivals towards the player's car so every race is close
      const k = 0.86 + i * 0.028 + Math.random() * 0.03;
      const p = { top: pp.top * k, accel: pp.accel / k, grip: Math.max(base.grip, pp.grip * 0.97), handling: pp.handling, nitro: 0 };
      const st = makeState(c, p, buildCar(c));
      st.ai = { lane: (Math.random() - 0.5) * 6, laneT: 0, skill: 0.9 + Math.random() * 0.1, mistakes: 0 };
      st.name = names[i];
      return st;
    });
    // grid: player 5th
    const order = [rivals[0], rivals[1], rivals[2], rivals[3], player, rivals[4]];
    const S = this.track.S, n = this.track.n;
    order.forEach((st, k) => {
      const row = Math.floor(k / 2), col = k % 2 ? 1 : -1;
      const i = (n - 4 - row * 5) % n;
      const s = S[i];
      st.x = s.x + s.nx * col * 2.9;
      st.z = s.z + s.nz * col * 2.9;
      st.yaw = Math.atan2(s.tx, s.tz);
      st.idx = i;
      st.d = s.d;
      st.lastD = s.d;
      st.lap = -1; // will become 0 when crossing the line
      this.scene.add(st.model.root);
      st.model.setNight(this.night || time === 'sunset');
      this.cars.push(st);
    });
    this.engine = new EngineSound(!!pc.ev);
    if (this.night) {
      // soft light travelling with the player so the car reads at night
      this.carLight = new THREE.PointLight('#ffe2c0', 40, 16, 1.6);
      this.scene.add(this.carLight);
    }
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.camYaw = player.yaw;
    this.shake = 0;
    this.placeCamera(true);
    this.hud.setup(this);
  }

  resize(w, h) {
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 1.4 ? 70 : 60;
    this.camera.updateProjectionMatrix();
  }

  cycleCamera() { this.camMode = (this.camMode + 1) % 3; this.settings.camera = this.camMode; }

  // ------------------------------------------------------------------ physics
  stepCar(st, dt, ctl) {
    const p = st.p;
    const vmax = (p.top / KMH) * (st.boosting ? 1.12 : 1);
    const a0 = (100 / KMH) / p.accel * 1.55; // m/s² at low speed (arcade-boosted)
    let thr = ctl.throttle, brk = ctl.brake;
    // engine force falls off towards top speed
    const vr = Math.max(0, st.v) / vmax;
    let acc = thr * a0 * Math.max(0, 1 - vr * vr) * (st.boosting ? 1.45 : 1);
    if (brk) acc -= st.v > 0.5 ? 10.5 * Math.min(1.15, p.grip) : 4.5; // brake / reverse
    acc -= 0.012 * st.v * Math.abs(st.v) * 0.12 + (thr ? 0 : 0.9 * Math.sign(st.v)); // drag + rolling
    st.v += acc * dt;
    if (!thr && !brk && Math.abs(st.v) < 0.3) st.v = 0;
    st.v = Math.max(-8, Math.min(vmax * 1.02, st.v));

    // steering
    const target = ctl.steer * 0.6 / (1 + Math.abs(st.v) / 13);
    st.steer += (target - st.steer) * Math.min(1, dt * 9);
    const wb = st.car.wb;
    let yawRate = (st.v / wb) * Math.tan(st.steer);
    const gLat = G * 1.85 * p.grip * (0.9 + p.handling * 0.1);
    const latAcc = Math.abs(st.v * yawRate);
    st.slip = 0;
    if (latAcc > gLat && Math.abs(st.v) > 3) {
      const over = latAcc / gLat;
      yawRate *= 1 / Math.sqrt(over);
      st.slip = Math.min(1, over - 1);
      st.v *= 1 - Math.min(0.5, (over - 1) * 0.6) * dt; // scrub speed
    }
    // visual drift angle (car body rotates into slide)
    const dTarget = Math.sign(st.steer) * Math.min(0.35, st.slip * 0.5) * Math.min(1, Math.abs(st.v) / 25);
    st.drift += (dTarget - st.drift) * Math.min(1, dt * 4);
    st.yaw += yawRate * dt;
    st.x += Math.sin(st.yaw) * st.v * dt;
    st.z += Math.cos(st.yaw) * st.v * dt;

    // track relation
    const nr = this.track.nearest(st.x, st.z, st.idx);
    st.idx = nr.i;
    const halfW = st.car.W / 2;
    const hw = ROAD_W / 2;
    const limit = hw + SIDEWALK - 0.6 - halfW;
    st.bump = 0;
    if (Math.abs(nr.lat) > hw - halfW * 0.4) {
      // on the kerb / pavement
      st.v *= 1 - 0.35 * dt;
      st.bump = 0.03;
    }
    if (Math.abs(nr.lat) > limit) {
      const s = nr.s;
      const push = Math.abs(nr.lat) - limit;
      const sg = Math.sign(nr.lat);
      st.x -= s.nx * sg * push;
      st.z -= s.nz * sg * push;
      // align heading towards track tangent and lose speed
      const ty = Math.atan2(s.tx, s.tz);
      let dy = ty - st.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
      if (Math.abs(dy) < Math.PI / 2) st.yaw += dy * Math.min(1, dt * 6);
      const impact = Math.abs(Math.sin(dy)) * Math.abs(st.v);
      st.v *= 1 - Math.min(0.6, 0.8 * dt + impact * 0.01);
      if (st.isPlayer && st.hitCooldown <= 0 && impact > 4) { thump(Math.min(0.6, impact / 30)); this.shake = Math.min(0.6, impact / 25); st.hitCooldown = 0.4; if (navigator.vibrate) navigator.vibrate(30); }
    }
    st.hitCooldown -= dt;

    // progress & laps
    const total = this.track.total;
    const d = nr.d < 0 ? nr.d + total : nr.d >= total ? nr.d - total : nr.d;
    if (st.lastD > total * 0.75 && d < total * 0.25) {
      st.lap++;
      if (st.lap >= 1) {
        const lt = this.raceTime - st.lapStart;
        st.bestLap = Math.min(st.bestLap, lt);
        if (st.isPlayer && st.lap < LAPS) this.hud.toast(`LAP ${st.lap + 1}/${LAPS}`, 'small');
      }
      st.lapStart = this.raceTime;
      if (st.lap >= LAPS && !st.finished) { st.finished = true; st.finishTime = this.raceTime; if (!st.ai) st.ai = { lane: 0, laneT: 99, skill: 0.85 }; }
    } else if (st.lastD < total * 0.25 && d > total * 0.75) {
      st.lap--;
    }
    st.lastD = d;
    st.d = d;
    st.prog = st.lap * total + d;

    // suspension feel
    st.pitch += ((-acc * 0.004) - st.pitch) * Math.min(1, dt * 6);
    st.roll += ((yawRate * st.v * 0.0035) - st.roll) * Math.min(1, dt * 6);
  }

  aiControl(st, dt) {
    const S = this.track.S, n = this.track.n, ai = st.ai;
    // lane changes / overtaking
    ai.laneT -= dt;
    if (ai.laneT <= 0) { ai.lane = (Math.random() - 0.5) * 7; ai.laneT = 3 + Math.random() * 4; }
    for (const o of this.cars) {
      if (o === st) continue;
      const gap = o.prog - st.prog;
      if (gap > 0 && gap < 14) {
        const on = this.track.nearest(o.x, o.z, o.idx);
        if (Math.abs(on.lat - ai.lane) < 2.6) ai.lane = on.lat > 0 ? on.lat - 3.6 : on.lat + 3.6;
      }
    }
    ai.lane = Math.max(-4.4, Math.min(4.4, ai.lane));
    const look = Math.round((9 + Math.abs(st.v) * 0.55) / 2);
    const tgt = S[(st.idx + look) % n];
    const tx = tgt.x + tgt.nx * ai.lane, tz = tgt.z + tgt.nz * ai.lane;
    const want = Math.atan2(tx - st.x, tz - st.z);
    let dy = want - st.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
    const steer = Math.max(-1, Math.min(1, dy * 3.2));
    // corner speed from curvature ahead
    let kmax = 0;
    for (let k = 2; k < 45; k += 2) kmax = Math.max(kmax, Math.abs(S[(st.idx + k) % n].curv));
    const gLat = G * 1.85 * st.p.grip * 0.96;
    let vCorner = Math.sqrt(gLat / Math.max(kmax, 1e-4)) * (0.93 + ai.skill * 0.07);
    // rubber band relative to the player
    const gapP = st.prog - this.player.prog;
    let band = 1;
    if (gapP > 90) band = 0.9; else if (gapP > 40) band = 0.96; else if (gapP < -140) band = 1.1; else if (gapP < -60) band = 1.04;
    const vmax = (st.p.top / KMH) * band * ai.skill;
    const vt = Math.min(vmax, vCorner);
    return { steer, throttle: st.v < vt ? 1 : 0, brake: st.v > vt + 3 ? 1 : 0 };
  }

  collide() {
    const cs = this.cars;
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const a = cs[i], b = cs[j];
      const dx = b.x - a.x, dz = b.z - a.z;
      if (dx * dx + dz * dz > 36) continue;
      // two circles per car along its length
      for (const oa of [-1.1, 1.1]) for (const ob of [-1.1, 1.1]) {
        const ax = a.x + Math.sin(a.yaw) * oa, az = a.z + Math.cos(a.yaw) * oa;
        const bx = b.x + Math.sin(b.yaw) * ob, bz = b.z + Math.cos(b.yaw) * ob;
        const ddx = bx - ax, ddz = bz - az, d = Math.hypot(ddx, ddz), min = (a.car.W + b.car.W) * 0.5;
        if (d < min && d > 1e-3) {
          const push = (min - d) * 0.5, nx = ddx / d, nz = ddz / d;
          a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
          // the one behind loses a little speed
          const back = a.prog < b.prog ? a : b, front = back === a ? b : a;
          const rel = back.v - front.v;
          if (rel > 0) { back.v -= rel * 0.45; front.v += rel * 0.25; }
          if ((a.isPlayer || b.isPlayer) && this.player.hitCooldown <= 0) { thump(0.35); this.shake = 0.35; this.player.hitCooldown = 0.35; }
        }
      }
    }
  }

  // ------------------------------------------------------------------ camera
  placeCamera(snap, dt = 0.016) {
    const st = this.player;
    const yawV = st.yaw + st.drift * 0.6;
    let dy = yawV - this.camYaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
    this.camYaw += dy * (snap ? 1 : Math.min(1, dt * 5.5));
    const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
    const L = st.car.L;
    let pos, look;
    if (this.camMode === 2) { // bumper
      pos = new THREE.Vector3(st.x + Math.sin(st.yaw) * (L * 0.2), 1.12 + st.car.H * 0.05, st.z + Math.cos(st.yaw) * (L * 0.2));
      look = new THREE.Vector3(st.x + Math.sin(st.yaw) * 30, 1.0, st.z + Math.cos(st.yaw) * 30);
    } else {
      const far = this.camMode === 1;
      const dist = (far ? 9.6 : 6.4) + L * 0.25, h = (far ? 3.5 : 2.25) + st.car.H * 0.2;
      pos = new THREE.Vector3(st.x - fx * dist, h, st.z - fz * dist);
      look = new THREE.Vector3(st.x + fx * 5, 1.05, st.z + fz * 5);
    }
    if (snap) { this.camPos.copy(pos); this.camLook.copy(look); }
    else {
      const k = this.camMode === 2 ? 1 : Math.min(1, dt * 9);
      this.camPos.lerp(pos, k);
      this.camLook.lerp(look, Math.min(1, dt * 12));
    }
    this.camera.position.copy(this.camPos);
    if (this.shake > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake * 0.4;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.3;
      this.shake = Math.max(0, this.shake - dt * 1.8);
    }
    const sp = Math.abs(st.v) / 60;
    if (st.boosting) { this.camera.position.x += (Math.random() - 0.5) * 0.05 * sp; this.camera.position.y += (Math.random() - 0.5) * 0.05 * sp; }
    this.camera.lookAt(this.camLook);
  }

  syncModel(st, dt) {
    const m = st.model;
    m.root.position.set(st.x, 0, st.z);
    m.root.rotation.y = st.yaw + st.drift;
    m.body.rotation.x = st.pitch;
    m.body.rotation.z = -st.roll * (1.2 - Math.min(0.6, (st.p.handling - 0.8)));
    m.body.position.y = st.bump ? (Math.random() - 0.5) * st.bump : 0;
    m.update(dt, st.v, st.steer * 1.0);
    m.setBrake(st._brk);
  }

  // ------------------------------------------------------------------ main update
  update(dt) {
    dt = Math.min(dt, 1 / 20);
    this.t += dt;
    this.track.tick(this.t);
    const pl = this.player;
    if (this.state === 'countdown') {
      const before = Math.ceil(this.countdown);
      this.countdown -= dt;
      const now = Math.ceil(this.countdown);
      if (now !== before && now >= 1 && now <= 3) { this.hud.toast(String(now)); beep(520, 0.16); }
      if (this.countdown <= 0) { this.state = 'race'; this.hud.toast('GO!', 'go'); beep(1040, 0.35); }
      // rev engine on throttle
      this.engine.update(this.input.throttle ? 0.75 : 0.12, this.input.throttle, 0, false, 0);
      for (const st of this.cars) this.syncModel(st, 0);
    } else if (this.state === 'race' || this.state === 'done') {
      this.raceTime += dt;
      for (const st of this.cars) {
        let ctl;
        if (st.isPlayer && this.state === 'race' && !st.finished) {
          ctl = { steer: this.input.steer, throttle: this.input.throttle, brake: this.input.braking };
          const want = this.input.boost && st.nitro > 0.02 && st.v > 3;
          st.boosting = want;
          if (want) st.nitro = Math.max(0, st.nitro - dt / (3.0 * st.p.nitro));
          else st.nitro = Math.min(1, st.nitro + dt * (0.035 + st.slip * 0.12));
        } else if (st.isPlayer) {
          ctl = this.aiControl(st, dt); // autopilot after finishing
          st.boosting = false;
        } else {
          ctl = this.aiControl(st, dt);
          st.boosting = false;
        }
        st._brk = ctl.brake > 0;
        this.stepCar(st, dt, ctl);
      }
      this.collide();
      for (const st of this.cars) this.syncModel(st, dt);
      const vmax = pl.p.top / KMH;
      this.engine.update(this.rpm01(pl, vmax), this.input.throttle, pl.slip, pl.boosting, Math.abs(pl.v) / vmax);
      if (this.state === 'race' && pl.finished) {
        this.state = 'done';
        this.finishDelay = 1.6;
        this.hud.toast('FINISH!', 'go');
      }
      if (this.state === 'done') {
        this.finishDelay -= dt;
        if (this.finishDelay <= 0 && !this.reported) { this.reported = true; this.engine.stop(); this.onFinish(this.results()); }
      }
    }
    this.placeCamera(false, dt);
    this.env.update(new THREE.Vector3(pl.x, 0, pl.z));
    if (this.carLight) this.carLight.position.set(pl.x - Math.sin(pl.yaw) * 2, 5, pl.z - Math.cos(pl.yaw) * 2);
    this.hud.update(this);
  }

  rpm01(st, vmax) {
    const gears = 6;
    const r = Math.abs(st.v) / vmax;
    const g = Math.min(gears, 1 + Math.floor(r * gears * 1.05));
    const lo = (g - 1) / gears, hi = g / gears;
    return 0.25 + 0.75 * Math.min(1, (r - lo) / (hi - lo));
  }

  standings() {
    return this.cars.slice().sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.prog - a.prog;
    });
  }
  results() {
    const st = this.standings();
    const total = this.track.total;
    return st.map((c, i) => {
      let time = c.finishTime;
      if (!c.finished) {
        const left = LAPS * total - c.prog;
        time = this.raceTime + left / Math.max(15, Math.abs(c.v));
      }
      return { pos: i + 1, name: c.name, car: `${c.car.make} ${c.car.model}`, time, me: !!c.isPlayer, best: c.bestLap };
    }).sort((a, b) => a.time - b.time).map((r, i) => ({ ...r, pos: i + 1 }));
  }

  render() { this.renderer.toneMappingExposure = this.env.T.exposure; this.renderer.render(this.scene, this.camera); }

  dispose() {
    this.engine.stop();
    for (const c of this.cars) c.model.dispose();
    this.track.dispose();
    this.env.dispose();
    this.scene.clear();
  }
}
