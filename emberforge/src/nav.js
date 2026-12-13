// Navigation grid + A* so the hero walks around trees, rocks, houses and ponds instead of pushing into them.
// One cell = 1 m over the square map [-half, half]; colliders are inflated by the walker's radius.
export class NavGrid {
  constructor(half, colliders, inflate = 0.6, cell = 1) {
    this.half = half; this.cell = cell;
    const n = (this.n = Math.ceil((half * 2) / cell));
    this.block = new Uint8Array(n * n);
    for (const c of colliders) {
      const r = c.r + inflate;
      const x0 = this.ix(c.x - r), x1 = this.ix(c.x + r), z0 = this.ix(c.z - r), z1 = this.ix(c.z + r);
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        const cx = this.wx(x), cz = this.wx(z);
        if ((cx - c.x) ** 2 + (cz - c.z) ** 2 < r * r) this.block[z * n + x] = 1;
      }
    }
    // the map border
    for (let i = 0; i < n; i++) { this.block[i] = this.block[(n - 1) * n + i] = this.block[i * n] = this.block[i * n + n - 1] = 1; }
    const N = n * n;
    this.g = new Float32Array(N); this.came = new Int32Array(N); this.stamp = new Int32Array(N); this.closed = new Int32Array(N); this.run = 0;
    this.heap = new Int32Array(N); this.hf = new Float32Array(N);
  }
  ix(v) { return Math.max(0, Math.min(this.n - 1, Math.floor((v + this.half) / this.cell))); }
  wx(i) { return -this.half + (i + 0.5) * this.cell; }
  blockedAt(x, z) { return this.block[this.ix(z) * this.n + this.ix(x)] === 1; }
  // straight walk possible? (samples every half cell)
  clear(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), steps = Math.ceil(d / (this.cell * 0.45));
    for (let i = 1; i <= steps; i++) { const t = i / steps; if (this.blockedAt(ax + (bx - ax) * t, az + (bz - az) * t)) return false; }
    return true;
  }
  // nearest free cell index around (x, z), searching outwards ring by ring
  free(x, z, maxR = 12) {
    const n = this.n, cx = this.ix(x), cz = this.ix(z);
    if (!this.block[cz * n + cx]) return cz * n + cx;
    for (let r = 1; r <= maxR; r++) {
      let best = -1, bd = 1e9;
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
        const X = cx + dx, Z = cz + dz; if (X < 0 || Z < 0 || X >= n || Z >= n) continue;
        const i = Z * n + X; if (this.block[i]) continue;
        const dd = (this.wx(X) - x) ** 2 + (this.wx(Z) - z) ** 2; if (dd < bd) { bd = dd; best = i; }
      }
      if (best >= 0) return best;
    }
    return -1;
  }
  // A* (8 neighbours, no corner cutting); returns smoothed world waypoints, or null
  path(ax, az, bx, bz, maxExpand = 9000) {
    const n = this.n, s = this.free(ax, az, 3), goal = this.free(bx, bz, 14);
    if (s < 0 || goal < 0) return null;
    const run = ++this.run, gx = goal % n, gz = (goal / n) | 0;
    const { g, came, stamp, closed, heap, hf } = this;
    let size = 0;
    const push = (i, f) => { let k = size++; heap[k] = i; hf[k] = f; while (k > 0) { const p = (k - 1) >> 1; if (hf[p] <= hf[k]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; [hf[p], hf[k]] = [hf[k], hf[p]]; k = p; } };
    const pop = () => { const top = heap[0]; size--; heap[0] = heap[size]; hf[0] = hf[size]; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < size && hf[l] < hf[m]) m = l; if (r < size && hf[r] < hf[m]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; [hf[m], hf[k]] = [hf[k], hf[m]]; k = m; } return top; };
    const hEst = (i) => { const dx = Math.abs((i % n) - gx), dz = Math.abs(((i / n) | 0) - gz); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    stamp[s] = run; g[s] = 0; came[s] = -1; push(s, hEst(s));
    let found = false, exp = 0, bestI = s, bestH = hEst(s);
    while (size > 0 && exp < maxExpand) {
      const cur = pop();
      if (closed[cur] === run) continue;
      closed[cur] = run; exp++;
      if (cur === goal) { found = true; break; }
      const h = hEst(cur); if (h < bestH) { bestH = h; bestI = cur; }
      const cx = cur % n, cz = (cur / n) | 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const X = cx + dx, Z = cz + dz; if (X < 0 || Z < 0 || X >= n || Z >= n) continue;
        const i = Z * n + X; if (this.block[i] || closed[i] === run) continue;
        if (dx && dz && (this.block[cz * n + X] || this.block[Z * n + cx])) continue; // no corner cutting
        const ng = g[cur] + (dx && dz ? 1.4142 : 1);
        if (stamp[i] !== run || ng < g[i]) { stamp[i] = run; g[i] = ng; came[i] = cur; push(i, ng + hEst(i)); }
      }
    }
    // unreachable / too far: walk to the closest point found
    let end = found ? goal : bestI;
    const cells = [];
    for (let i = end; i !== -1; i = came[i]) cells.push(i);
    cells.reverse();
    if (cells.length < 2 && !found) return null;
    const pts = cells.map((i) => [this.wx(i % n), this.wx((i / n) | 0)]);
    if (found) pts[pts.length - 1] = [bx, bz];
    // string pulling: keep only the corners we can't see past
    const out = [];
    let a = [ax, az], k = 0;
    while (k < pts.length - 1) {
      let j = pts.length - 1;
      while (j > k + 1 && !this.clear(a[0], a[1], pts[j][0], pts[j][1])) j--;
      out.push(pts[j]); a = pts[j]; k = j;
    }
    if (!out.length) out.push(pts[pts.length - 1]);
    return out;
  }
}
