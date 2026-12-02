export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function resolveCircle(pos, radius, boxes) {
  for (let pass = 0; pass < 3; pass++) {
    for (const box of boxes) {
      if (box.enabled === false) continue;
      if (box.maxY < 0.45) continue;
      if (box.minY > 1.85) continue;
      const closestX = clamp(pos.x, box.minX, box.maxX);
      const closestZ = clamp(pos.z, box.minZ, box.maxZ);
      let dx = pos.x - closestX;
      let dz = pos.z - closestZ;
      const radiusSq = radius * radius;
      const distSq = dx * dx + dz * dz;
      if (distSq >= radiusSq) continue;

      if (distSq < 1e-8) {
        const left = pos.x - box.minX;
        const right = box.maxX - pos.x;
        const south = pos.z - box.minZ;
        const north = box.maxZ - pos.z;
        const min = Math.min(left, right, south, north);
        if (min === left) pos.x = box.minX - radius;
        else if (min === right) pos.x = box.maxX + radius;
        else if (min === south) pos.z = box.minZ - radius;
        else pos.z = box.maxZ + radius;
      } else {
        const dist = Math.sqrt(distSq);
        const push = (radius - dist) / dist;
        pos.x += dx * push;
        pos.z += dz * push;
      }
    }
  }
}

export function rayBoxDistance(origin, direction, box, maxDistance) {
  let tMin = 0;
  let tMax = maxDistance;
  const o = [origin.x, origin.y, origin.z];
  const d = [direction.x, direction.y, direction.z];
  const b0 = [box.minX, box.minY, box.minZ];
  const b1 = [box.maxX, box.maxY, box.maxZ];

  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-8) {
      if (o[i] < b0[i] || o[i] > b1[i]) return null;
      continue;
    }
    let t1 = (b0[i] - o[i]) / d[i];
    let t2 = (b1[i] - o[i]) / d[i];
    if (t1 > t2) {
      const swap = t1;
      t1 = t2;
      t2 = swap;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  if (tMax < 0) return null;
  if (tMin < 0) return 0;
  return tMin <= maxDistance ? tMin : null;
}

export function nearestHit(origin, direction, boxes, maxDistance) {
  let best = null;
  for (const box of boxes) {
    const distance = rayBoxDistance(origin, direction, box, maxDistance);
    if (distance === null) continue;
    if (best === null || distance < best) best = distance;
  }
  return best;
}

export function sampleHeight(x, z, surfaces) {
  let height = 0;
  for (const surface of surfaces) {
    if (x < surface.minX || x > surface.maxX || z < surface.minZ || z > surface.maxZ) continue;
    if (surface.y >= height) height = surface.y;
  }
  return height;
}
