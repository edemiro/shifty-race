// Facade atlas + instanced-feel merged building geometry with lit windows at night.
import * as THREE from 'three';

// Atlas: 4 styles (columns) x 2 rows (top row = upper floors, bottom row = ground floor). Alpha = window mask.
const TILE = 128;
let atlasTex = null;
function makeAtlas() {
  const c = document.createElement('canvas');
  c.width = TILE * 4; c.height = TILE * 2;
  const g = c.getContext('2d');
  const tile = (col, row, fn) => { g.save(); g.translate(col * TILE, row * TILE); g.beginPath(); g.rect(0, 0, TILE, TILE); g.clip(); fn(g); g.restore(); };
  // window helper: glass with alpha=1, wall alpha 0.
  const glass = (x, y, w, h, top = '#2a3a4f', bot = '#7d93ab') => {
    const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, top); gr.addColorStop(1, bot);
    g.fillStyle = gr; g.fillRect(x, y, w, h);
  };
  const wall = (col = '#efebe3') => { g.fillStyle = col; g.fillRect(0, 0, TILE, TILE); };
  // NB: we paint everything opaque first, then write the alpha mask via destination-out trick per tile.
  // ---- style 0 : Istanbul apartment
  tile(0, 0, () => {
    wall('#f2eee6');
    g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(0, 118, TILE, 10); // floor slab line
    glass(20, 22, 40, 70); glass(70, 22, 40, 70);
    g.fillStyle = '#d9d2c6'; g.fillRect(16, 18, 98, 5); // lintel
    g.fillStyle = '#5b5b5b'; for (let i = 0; i < 11; i++) g.fillRect(14 + i * 10, 94, 2, 22); // balcony rail
    g.fillRect(12, 92, 104, 3); g.fillRect(12, 114, 104, 3);
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(12, 117, 104, 4);
  });
  tile(0, 1, () => {
    wall('#e6e0d4');
    glass(10, 34, 108, 80, '#3a4656', '#97a8b8');
    g.fillStyle = '#b8442f'; g.beginPath(); g.moveTo(4, 20); g.lineTo(124, 20); g.lineTo(118, 36); g.lineTo(10, 36); g.fill(); // awning
    g.fillStyle = 'rgba(255,255,255,0.35)'; for (let i = 0; i < 8; i++) g.fillRect(8 + i * 15, 20, 7, 16);
    g.fillStyle = '#444'; g.fillRect(60, 34, 3, 80);
  });
  // ---- style 1 : glass office tower
  tile(1, 0, () => {
    glass(0, 0, TILE, TILE, '#3d5873', '#88a7c2');
    g.fillStyle = '#c9d2db'; g.fillRect(0, 0, TILE, 6); g.fillRect(0, 0, 5, TILE); g.fillRect(62, 0, 4, TILE);
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(8, 10, 20, 100);
  });
  tile(1, 1, () => {
    glass(0, 0, TILE, TILE, '#2c3a49', '#6f8396');
    g.fillStyle = '#b9c3cc'; g.fillRect(0, 0, TILE, 10); g.fillRect(0, 0, 6, TILE); g.fillRect(62, 10, 4, TILE);
  });
  // ---- style 2 : old house (bay windows, frames)
  tile(2, 0, () => {
    wall('#eee6da');
    g.fillStyle = '#ffffff'; g.fillRect(30, 18, 68, 84);
    glass(36, 24, 26, 72, '#2a2f3a', '#6c7685'); glass(66, 24, 26, 72, '#2a2f3a', '#6c7685');
    g.fillStyle = '#ffffff'; g.fillRect(36, 56, 56, 4);
    g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(26, 102, 76, 6);
    g.fillStyle = 'rgba(0,0,0,0.06)'; for (let y = 0; y < TILE; y += 9) g.fillRect(0, y, TILE, 1); // siding
  });
  tile(2, 1, () => {
    wall('#e2d8c8');
    g.fillStyle = '#5b3a22'; g.fillRect(44, 34, 40, 94); // door
    g.fillStyle = '#c8a46a'; g.fillRect(76, 80, 4, 4);
    glass(10, 46, 24, 40, '#2a2f3a', '#6c7685'); glass(94, 46, 24, 40, '#2a2f3a', '#6c7685');
  });
  // ---- style 3 : warehouse / industrial
  tile(3, 0, () => {
    wall('#d7dadc');
    g.fillStyle = 'rgba(0,0,0,0.12)'; for (let x = 0; x < TILE; x += 8) g.fillRect(x, 0, 2, TILE); // corrugation
    glass(14, 18, 100, 22, '#3a4656', '#8798a8');
  });
  tile(3, 1, () => {
    wall('#cfd3d6');
    g.fillStyle = 'rgba(0,0,0,0.12)'; for (let x = 0; x < TILE; x += 8) g.fillRect(x, 0, 2, TILE);
    g.fillStyle = '#9aa0a6'; g.fillRect(16, 26, 96, 102);
    g.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 30; y < TILE; y += 7) g.fillRect(16, y, 96, 2);
  });
  // alpha mask: recompute from colour "blueness/darkness" of glass areas → put into alpha channel
  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], gg = d[i + 1], b = d[i + 2];
    const isGlass = b > r + 12 && b > gg - 4 && r < 170;
    d[i + 3] = isGlass ? 255 : 0;
  }
  // keep RGB intact by storing alpha separately: canvas premultiplies, so build texture from data directly
  const tex = new THREE.DataTexture(new Uint8Array(d.buffer.slice(0)), c.width, c.height, THREE.RGBAFormat);
  // canvas rows go top→bottom; DataTexture rows bottom→top → flip
  const rowBytes = c.width * 4, flipped = new Uint8Array(d.length);
  for (let y = 0; y < c.height; y++) flipped.set(d.subarray(y * rowBytes, (y + 1) * rowBytes), (c.height - 1 - y) * rowBytes);
  tex.image.data = flipped;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function facadeMaterial(nightUniform) {
  if (!atlasTex) atlasTex = makeAtlas();
  const m = new THREE.MeshStandardMaterial({ map: atlasTex, vertexColors: true, roughness: 0.82, metalness: 0.05 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = nightUniform;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 bInfo; varying vec3 vInfo; varying vec2 vTile;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvInfo = bInfo; vTile = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uNight; varying vec3 vInfo; varying vec2 vTile;
        float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }`)
      .replace('#include <map_fragment>', `
        float styleCol = floor(vInfo.x + 0.5);
        float bSeed = floor(vInfo.y + 0.5);
        float isRoof = step(vInfo.z, 0.5);
        vec2 cell = fract(vTile);
        float row = vTile.y < 1.0 ? 0.0 : 0.5;
        vec2 auv = vec2((styleCol + cell.x) * 0.25, row + cell.y * 0.5);
        vec4 tx = textureGrad(map, auv, dFdx(vTile) * vec2(0.25, 0.5), dFdy(vTile) * vec2(0.25, 0.5));
        tx.rgb = mix(tx.rgb, vec3(0.42), isRoof);
        float wmask = tx.a * (1.0 - isRoof);
        diffuseColor.rgb *= mix(tx.rgb, tx.rgb * 0.55 + 0.1, wmask * (1.0 - step(0.5, abs(styleCol - 1.0))) );
      `)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float cellPx = max(fwidth(vTile).x, fwidth(vTile).y);
        float lit = mix(step(0.58, h21(floor(vTile) + bSeed * 1.37)), 0.42, smoothstep(0.18, 0.6, cellPx));
        float warm = h21(floor(vTile).yx + bSeed * 3.1);
        vec3 wc = mix(vec3(1.0, 0.72, 0.38), vec3(0.75, 0.85, 1.0), step(0.75, warm));
        totalEmissiveRadiance += uNight * wmask * lit * wc * (styleCol == 1.0 ? 0.55 : 1.35);
        totalEmissiveRadiance += uNight * wmask * (1.0 - lit) * vec3(0.02, 0.03, 0.05);
      `)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.28, wmask);`);
  };
  m.customProgramCacheKey = () => 'facade1';
  return m;
}

// Accumulates boxes into one geometry. Each box: centre, size, yaw, colour, style, seed.
export class BuildingBatch {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.info = []; this.idx = []; this.n = 0; this.roofPos = []; this.roofCol = []; this.roofIdx = []; this.rn = 0; }
  addBox(cx, cz, w, d, h, yaw, color, style, seed, opts = {}) {
    const bay = style === 1 ? 3.2 : style === 3 ? 6 : 3.4;
    const floor = style === 3 ? 4.5 : 3.1;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const y0 = opts.base || 0;
    const corners = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, z]) => [cx + x * c + z * s, cz - x * s + z * c]);
    const col = new THREE.Color(color);
    const face = (p0, p1, p2, p3, n, uw, uh, roof) => {
      const b = this.n;
      for (const p of [p0, p1, p2, p3]) { this.pos.push(...p); this.nor.push(...n); this.col.push(col.r, col.g, col.b); this.info.push(style, seed, roof ? 0 : 1); }
      this.uv.push(0, 0, uw, 0, uw, uh, 0, uh);
      if (roof) this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      else this.idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
      this.n += 4;
    };
    const top = y0 + h;
    for (let i = 0; i < 4; i++) {
      const a = corners[i], bq = corners[(i + 1) % 4];
      const ex = bq[0] - a[0], ez = bq[1] - a[1];
      const len = Math.hypot(ex, ez);
      const n = [ez / len, 0, -ex / len];
      face([a[0], y0, a[1]], [bq[0], y0, bq[1]], [bq[0], top, bq[1]], [a[0], top, a[1]], n, Math.max(1, Math.round(len / bay)), h / floor, false);
    }
    face([corners[3][0], top, corners[3][1]], [corners[2][0], top, corners[2][1]], [corners[1][0], top, corners[1][1]], [corners[0][0], top, corners[0][1]], [0, 1, 0], 0.01, 0.01, true);
    if (opts.pitched) this.addPitched(corners, top, opts.pitched, opts.roofColor || '#a4513a', w, d, yaw);
  }
  addPitched(corners, top, rh, color, w, d) {
    const col = new THREE.Color(color);
    // ridge along the longer side
    const [a, b, c, e] = corners;
    const along = w >= d;
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const r0 = along ? mid(a, e) : mid(a, b), r1 = along ? mid(b, c) : mid(e, c);
    const R0 = [r0[0], top + rh, r0[1]], R1 = [r1[0], top + rh, r1[1]];
    const A = [a[0], top, a[1]], B = [b[0], top, b[1]], C = [c[0], top, c[1]], E = [e[0], top, e[1]];
    const tri = (p, q, r) => {
      const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = r[0] - p[0], vy = r[1] - p[1], vz = r[2] - p[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      if (ny < 0) { [q, r] = [r, q]; nx = -nx; ny = -ny; nz = -nz; }
      const k = this.rn;
      for (const P of [p, q, r]) { this.roofPos.push(...P, nx, ny, nz); this.roofCol.push(col.r, col.g, col.b); }
      this.roofIdx.push(k, k + 1, k + 2);
      this.rn += 3;
    };
    if (along) {
      tri(A, B, R1); tri(A, R1, R0); tri(E, R0, R1); tri(E, R1, C);
      tri(A, R0, E); tri(B, C, R1);
    } else {
      tri(A, R0, E); tri(E, R0, R1); tri(B, C, R1); tri(B, R1, R0);
      tri(A, B, R0); tri(E, R1, C);
    }
  }
  build(material, roofMaterial) {
    const out = new THREE.Group();
    if (this.n) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
      g.setAttribute('bInfo', new THREE.Float32BufferAttribute(this.info, 3));
      g.setIndex(this.idx);
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, material);
      m.castShadow = true; m.receiveShadow = false;
      out.add(m);
    }
    if (this.rn) {
      const g = new THREE.BufferGeometry();
      const P = [], N = [];
      for (let i = 0; i < this.roofPos.length; i += 6) { P.push(this.roofPos[i], this.roofPos[i + 1], this.roofPos[i + 2]); N.push(this.roofPos[i + 3], this.roofPos[i + 4], this.roofPos[i + 5]); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.roofCol, 3));
      g.setIndex(this.roofIdx);
      const m = new THREE.Mesh(g, roofMaterial);
      m.castShadow = true;
      out.add(m);
    }
    return out;
  }
}
export function _atlas() { if (!atlasTex) atlasTex = makeAtlas(); return atlasTex; }
