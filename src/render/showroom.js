// Menu / garage backdrop: a rooftop platform over the Bosphorus at sunset with the car on a turntable.
import * as THREE from 'three';
import { setupEnvironment } from './env.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildCar } from './carModel.js';
import { LANDMARKS, setLandmarkNight } from './landmarks.js';
import { waterMaterial, hills } from './nature.js';
import { BuildingBatch, facadeMaterial } from './buildings.js';
import { mergeByMaterial } from './merge.js';

export class Showroom {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 9000);
    this.env = setupEnvironment(renderer, this.scene, 'night', { shadowSize: 8, shadowRes: 1024, fogScale: 0.35 });
    this.env.update(new THREE.Vector3());
    // studio reflections for the car paint + key/rim lights
    const pm = new THREE.PMREMGenerator(renderer);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    pm.dispose();
    renderer.toneMappingExposure = 1.0;
    const key = new THREE.SpotLight('#fff2e6', 160, 30, 0.55, 0.6, 1.6);
    key.position.set(5, 8, 6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
    this.scene.add(key, key.target);
    const rim = new THREE.SpotLight('#7fb4ff', 120, 30, 0.6, 0.7, 1.6);
    rim.position.set(-6, 5, -6);
    this.scene.add(rim, rim.target);
    const fill = new THREE.PointLight('#ff7a3a', 12, 14, 1.5);
    fill.position.set(0, 0.6, 5.5);
    this.scene.add(fill);
    this.t = 0;
    this.spin = 0;
    this.drag = 0;
    this.mode = 'start';
    this.camT = new THREE.Vector3();
    this.lookT = new THREE.Vector3();
    this.camP = new THREE.Vector3(9, 2.5, 9);
    this.lookP = new THREE.Vector3();
    const s = this.scene;

    // turntable platform
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.6, 0.25, 64), new THREE.MeshPhysicalMaterial({ color: '#15171c', roughness: 0.22, metalness: 0.6, clearcoat: 1, clearcoatRoughness: 0.08 }));
    deck.position.y = -0.125; deck.receiveShadow = true; s.add(deck);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.035, 8, 96), new THREE.MeshStandardMaterial({ color: '#ff6a2a', emissive: '#ff5a1f', emissiveIntensity: 2.2 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.01; s.add(ring);
    this.ring = ring;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(60, 1, 40), new THREE.MeshStandardMaterial({ color: '#3a3c40', roughness: 0.9 }));
    roof.position.set(0, -0.75, 4); roof.receiveShadow = true; s.add(roof);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(60, 0.08, 0.08), new THREE.MeshStandardMaterial({ color: '#888', metalness: 0.8, roughness: 0.3 }));
    rail.position.set(0, 0.9, -16); s.add(rail);

    // the city: Bosphorus, far shore, bridge, Galata, mosque, Maiden's Tower
    const water = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), waterMaterial('#24506a', 0));
    water.rotation.x = -Math.PI / 2; water.position.y = -60; s.add(water);
    this.water = water;
    s.add(hills({ cx: 0, cz: 0, r0: 1400, r1: 3800, h: 260, color: '#4c5446', color2: '#61655a', arc: [Math.PI * 1.05, Math.PI * 1.95], seed: 5 }));
    const nightU = { value: 1 };
    const fac = facadeMaterial(nightU);
    const hb = new BuildingBatch();
    let seed = 3;
    const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 520; i++) {
      const a = Math.PI * (1.08 + R() * 0.84), r = 700 + R() * 1300;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const old = R() < 0.5;
      hb.addBox(x, z, 14 + R() * 16, 12 + R() * 10, (old ? 9 : 15) + R() * 20, R() * 3, old ? ['#e7d6bd', '#d9b99b', '#efe6d6', '#cdb8a0'][i % 4] : ['#e9e2cf', '#d4d9dc', '#f0dcc8'][i % 3], old ? 2 : 0, R() * 100, { base: -60 + Math.max(0, (r - 700) * 0.08) });
    }
    for (let i = 0; i < 160; i++) {
      const x = -400 + R() * 800, z = -60 - R() * 220;
      if (Math.abs(x) < 30 && z > -120) continue;
      hb.addBox(x, z, 12 + R() * 10, 12 + R() * 8, 8 + R() * 24, 0, ['#e7d6bd', '#d9b99b', '#efe6d6', '#cdb8a0', '#c9d3d6'][i % 5], R() < 0.5 ? 0 : 2, R() * 100, { base: -60 });
    }
    s.add(hb.build(fac, new THREE.MeshStandardMaterial({ vertexColors: true })));
    const bridge = LANDMARKS.bridge(1560);
    bridge.position.set(-300, -60, -1500); bridge.rotation.y = 0.35; s.add(mergeByMaterial(bridge));
    const galata = LANDMARKS.galata(); galata.position.set(-230, -60, -420); s.add(mergeByMaterial(galata));
    const mosque = LANDMARKS.grandMosque(); mosque.position.set(260, -60, -620); mosque.rotation.y = 0.4; s.add(mergeByMaterial(mosque));
    const maiden = LANDMARKS.maiden(); maiden.position.set(420, -60, -900); s.add(mergeByMaterial(maiden));
    const tv = LANDMARKS.tvTower(); tv.position.set(900, -60, -2600); s.add(mergeByMaterial(tv));
    const ferry = LANDMARKS.ferry(); ferry.position.set(80, -60, -800); ferry.rotation.y = 1.2; s.add(mergeByMaterial(ferry));
    this.ferry = ferry;
    setLandmarkNight(1);
    this.car = null;
    this.carKey = '';
  }

  setCar(car, opts) {
    const key = JSON.stringify([car.id, opts.paint, opts.rim, opts.livery]);
    if (key === this.carKey) return;
    this.carKey = key;
    if (this.car) { this.scene.remove(this.car.root); this.car.dispose(); }
    this.car = buildCar(car, opts);
    this.car.setNight(true);
    this.car.root.rotation.y = this.spin;
    this.scene.add(this.car.root);
  }

  setMode(mode) { this.mode = mode; }

  resize(w, h) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  update(dt) {
    this.t += dt;
    if (this.water.material.userData.tick) this.water.material.userData.tick(this.t);
    this.ferry.position.x += dt * 2;
    if (this.drag === 0) this.spin += dt * (this.mode === 'start' ? 0.22 : 0.12);
    if (this.car) this.car.root.rotation.y = this.spin;
    this.ring.material.emissiveIntensity = 1.8 + Math.sin(this.t * 2) * 0.4;
    // camera framing: on the start screen the car sits right of centre
    const aspect = this.camera.aspect;
    if (this.mode === 'start') {
      this.camT.set(-3.4, 1.55, 7.6);
      this.lookT.set(-1.9 - (aspect > 2 ? 0.5 : 0), 0.95, -1.2);
    } else {
      const far = aspect < 1.7 ? 1.15 : 1;
      this.camT.set(5.4 * far, 1.85, 5.0 * far);
      this.lookT.set(0.55, 0.55, 0);
    }
    const k = Math.min(1, dt * 3);
    this.camP.lerp(this.camT, k);
    this.lookP.lerp(this.lookT, k);
    this.camera.position.copy(this.camP);
    this.camera.lookAt(this.lookP);
  }
  render() { this.renderer.toneMappingExposure = 1.0; this.renderer.render(this.scene, this.camera); }
}
