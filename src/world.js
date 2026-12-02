import * as THREE from 'three';
import { mulberry32 } from './textures.js';

const FLOOR = 3.02;

const geos = new Map();
const mats = new Map();

function box(w, h, d) {
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}`;
  let geometry = geos.get(key);
  if (!geometry) {
    geometry = new THREE.BoxGeometry(w, h, d);
    geos.set(key, geometry);
  }
  return geometry;
}

function material(color, roughness = 0.9, metalness = 0) {
  const key = `${color}|${roughness}|${metalness}`;
  let mat = mats.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    mats.set(key, mat);
  }
  return mat;
}

function addMesh(parent, geometry, mat, x, y, z, cast = true) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function solid(world, minX, maxX, minZ, maxZ, maxY, minY = 0) {
  const collider = { minX, maxX, minY, maxY, minZ, maxZ, enabled: true };
  world.colliders.push(collider);
  return collider;
}

function wait() {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

export async function createWorld(scene, textures, progress) {
  const world = { colliders: [], surfaces: [], doors: [] };
  const plasterCache = new Map();

  function plaster(hex, width) {
    const key = `${hex}|${width.toFixed(1)}`;
    if (plasterCache.has(key)) return plasterCache.get(key);
    const map = textures.wallTexture(hex).clone();
    map.repeat.set(Math.max(1, width / 3.3), 1);
    map.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.93, metalness: 0 });
    plasterCache.set(key, mat);
    return mat;
  }

  function patterned(source, rx, ry, color, roughness, metalness = 0) {
    const map = source.clone();
    map.repeat.set(rx, ry);
    map.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map, color, roughness, metalness });
  }

  const concreteLooks = ['#ffffff', '#f0e8dc', '#e3dacb', '#d5cdc0'].map((tint) =>
    patterned(textures.concrete, 1.6, 1.6, tint, 0.94),
  );
  const asphaltLooks = patterned(textures.asphalt, 6, 2, '#ffffff', 0.96, 0.02);
  const dirtMat = patterned(textures.dirt, 18, 18, '#ffffff', 1);
  const glass = material('#1a272e', 0.16, 0.62);
  const trimMetal = material('#2c3034', 0.45, 0.4);
  const bark = material('#6a5138', 0.95);
  const wireMat = material('#241f1c', 0.6, 0.2);
  const leafMat = new THREE.MeshStandardMaterial({
    map: textures.leaf,
    color: '#ffffff',
    roughness: 0.85,
    side: THREE.DoubleSide,
    alphaTest: 0.45,
  });

  const ground = new THREE.Mesh(new THREE.CircleGeometry(180, 48), dirtMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  function road(x, z, w, d) {
    const mat = patterned(textures.asphalt, Math.max(1, w / 3.2), Math.max(1, d / 3.2), '#ffffff', 0.97, 0.03);
    addMesh(scene, box(w, 0.06, d), mat, x, 0.03, z, false);
    world.surfaces.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, y: 0.03 });
  }

  function patch(x, z, w, d) {
    addMesh(scene, box(w, 0.02, d), concreteLooks[2], x, 0.07, z, false);
  }

  road(0, 0, 68, 6.7);
  road(-16, 9.4, 4.4, 11.0);
  road(-16, -9.35, 4.4, 11.5);
  road(-16, -24.35, 4.4, 8.5);
  road(0, -17.15, 66, 4.4);

  patch(-8, 0.4, 3.2, 1.6);
  patch(14, -0.6, 2.4, 2.1);
  patch(-22, -17, 2.8, 1.5);
  patch(6, 1.2, 1.8, 1.1);

  function gutter(x, z, w, d) {
    addMesh(scene, box(w, 0.04, d), material('#3a3834', 0.95), x, 0.02, z, false);
  }
  gutter(0, 3.55, 68, 0.28);
  gutter(0, -3.55, 68, 0.28);

  function sidewalkRun(x0, x1, z, depth, seed) {
    const rand = mulberry32(seed);
    let cursor = x0;
    while (cursor < x1 - 0.5) {
      const width = 1.35 + rand() * 0.55;
      const gap = rand() > 0.8 ? 0.42 : 0.07;
      const height = 0.07 + rand() * 0.045;
      const sink = rand() > 0.88 ? -0.025 : 0;
      if (rand() > 0.08) {
        const cx = Math.min(cursor + width / 2, x1 - width / 2);
        const top = Math.max(0.05, height + sink);
        addMesh(scene, box(width, top, depth), concreteLooks[Math.floor(rand() * 4)], cx, top / 2, z, false);
        world.surfaces.push({
          minX: cx - width / 2,
          maxX: cx + width / 2,
          minZ: z - depth / 2,
          maxZ: z + depth / 2,
          y: top,
        });
      }
      cursor += width + gap;
    }
  }

  sidewalkRun(-33, -18.5, 4.75, 1.7, 11);
  sidewalkRun(-13.5, 9.2, 4.75, 1.7, 12);
  sidewalkRun(12.1, 33, 4.75, 1.7, 13);
  sidewalkRun(-33, -18.5, -4.75, 1.55, 29);
  sidewalkRun(-13.5, 33, -4.75, 1.55, 30);
  sidewalkRun(-33, -19.5, -20.05, 0.9, 41);
  sidewalkRun(-12, 8.2, -20.05, 0.9, 52);
  sidewalkRun(12.4, 32, -20.05, 0.9, 63);

  function alley(x, z0, z1) {
    const rand = mulberry32(70 + Math.floor(z0));
    let cursor = z0;
    while (cursor < z1 - 0.4) {
      const length = 1.2 + rand() * 0.7;
      const height = 0.05 + rand() * 0.03;
      if (rand() > 0.12) {
        const cz = cursor + length / 2;
        addMesh(scene, box(2.15, height, length), concreteLooks[Math.floor(rand() * 4)], x, height / 2, cz, false);
        world.surfaces.push({
          minX: x - 1.05,
          maxX: x + 1.05,
          minZ: cz - length / 2,
          maxZ: cz + length / 2,
          y: height,
        });
      }
      cursor += length + 0.1;
    }
  }
  alley(10.6, 3.7, 8.2);
  alley(10.6, -13.6, -3.7);
  alley(10.6, -26.8, -20.6);

  progress(30, 'Laying Rue Sainte-Anne');
  await wait();

  function metalRoof(color) {
    return new THREE.MeshStandardMaterial({
      color,
      roughness: 0.62,
      metalness: 0.18,
    });
  }

  function addWindow(parent, x, y, z, w, h, bars, shutter) {
    const zFace = z;
    addMesh(parent, box(w + 0.08, 0.06, 0.1), material('#d9d3c8', 0.8), x, y - h / 2, zFace + 0.05, false);
    addMesh(parent, box(w + 0.06, h + 0.06, 0.05), material('#f4f0e8', 0.7), x, y, zFace + 0.03, false);
    addMesh(parent, box(w - 0.08, h - 0.08, 0.03), glass, x, y, zFace + 0.012, false);
    if (bars) {
      for (let i = -1; i <= 1; i++) {
        addMesh(parent, box(0.02, h - 0.12, 0.02), trimMetal, x + i * (w / 4), y, zFace + 0.06, false);
      }
      addMesh(parent, box(w - 0.1, 0.02, 0.02), trimMetal, x, y, zFace + 0.06, false);
    }
    if (shutter) {
      const panel = addMesh(parent, box(0.16, h - 0.08, 0.03), material(shutter, 0.75), x - w / 2 - 0.02, y, zFace + 0.07, false);
      panel.rotation.y = -0.5;
    }
  }

  function addDoor(parent, x, z, color) {
    const frame = material('#efeae2', 0.75);
    addMesh(parent, box(1.28, 0.1, 0.12), frame, x, 2.24, z + 0.02, false);
    addMesh(parent, box(0.08, 2.2, 0.1), frame, x - 0.6, 1.12, z + 0.02, false);
    addMesh(parent, box(0.08, 2.2, 0.1), frame, x + 0.6, 1.12, z + 0.02, false);
    const hinge = new THREE.Group();
    hinge.position.set(x - 0.5, 0, z + 0.1);
    parent.add(hinge);
    addMesh(hinge, box(0.94, 2.08, 0.07), material(color, 0.62), 0.47, 1.1, 0, true);
    addMesh(hinge, box(0.045, 0.09, 0.045), material('#d7b15a', 0.35, 0.55), 0.82, 1.02, 0.05, false);
    return hinge;
  }

  function addOpening(parent, specX, zFace, label, awningColors, doorColor) {
    addMesh(parent, box(1.85, 2.25, 0.55), material('#14181b', 0.9), specX, 1.2, zFace - 0.2, false);
    addMesh(parent, box(1.95, 0.08, 0.08), material('#eee8dc', 0.7), specX, 2.28, zFace + 0.04, false);
    addMesh(parent, box(0.08, 2.2, 0.08), material('#eee8dc', 0.7), specX - 0.9, 1.15, zFace + 0.04, false);
    addMesh(parent, box(0.08, 2.2, 0.08), material('#eee8dc', 0.7), specX + 0.9, 1.15, zFace + 0.04, false);
    for (let i = 0; i < 5; i++) {
      addMesh(parent, box(1.7, 0.045, 0.05), material('#8d9296', 0.45, 0.4), specX, 2.05 - i * 0.05, zFace + 0.08, false);
    }
    const goods = ['#c4473a', '#e2b43a', '#3c8a4a', '#f2f2f0', '#2d5f8a'];
    goods.forEach((color, index) => {
      const gx = specX - 0.7 + index * 0.34;
      addMesh(parent, box(0.26, 0.22 + (index % 2) * 0.12, 0.26), material(color, 0.7), gx, 0.78, zFace + 0.16, false);
    });
    const awningMap = textures.awningTexture(awningColors[0], awningColors[1]);
    const awning = addMesh(
      parent,
      box(2.15, 0.045, 1.15),
      new THREE.MeshStandardMaterial({ map: awningMap, roughness: 0.75 }),
      specX,
      2.42,
      zFace + 0.52,
      true,
    );
    awning.rotation.x = 0.22;
    const signMap = textures.signTexture(label, '#f7f1e4', '#1d2428');
    addMesh(parent, box(1.85, 0.48, 0.05), new THREE.MeshStandardMaterial({ map: signMap, roughness: 0.7 }), specX, 2.85, zFace + 0.08, false);
    addMesh(parent, box(0.42, 1.85, 0.05), material(doorColor, 0.62), specX + 0.62, 1.05, zFace + 0.1, false);
  }

  function addBuilding(spec) {
    const group = new THREE.Group();
    const facingNorth = Math.cos(spec.rot) > 0.5;
    const centerZ = facingNorth ? spec.frontZ - spec.d / 2 : spec.frontZ + spec.d / 2;
    group.position.set(spec.x, 0, centerZ);
    group.rotation.y = spec.rot;
    scene.add(group);

    const height = spec.floors * FLOOR;
    const wallMat = plaster(spec.color, spec.w);
    const wallT = 0.2;
    const cos = Math.cos(spec.rot);
    const sin = Math.sin(spec.rot);
    const toWorld = (lx, lz) => ({
      x: spec.x + lx * cos + lz * sin,
      z: centerZ - lx * sin + lz * cos,
    });
    const localSolid = (lx0, lx1, lz0, lz1, maxY, minY = 0) => {
      const points = [[lx0, lz0], [lx1, lz0], [lx0, lz1], [lx1, lz1]].map(([lx, lz]) => toWorld(lx, lz));
      const xs = points.map((point) => point.x);
      const zs = points.map((point) => point.z);
      return solid(world, Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), maxY, minY);
    };

    if (spec.floors > 1) {
      const upperH = height - FLOOR;
      const upperMat = spec.rebar ? plaster('#cfc8bc', spec.w) : wallMat;
      addMesh(group, box(spec.w, upperH, spec.d), upperMat, 0, FLOOR + upperH / 2, 0, true);
      localSolid(-spec.w / 2, spec.w / 2, -spec.d / 2, spec.d / 2, height + 1.2, FLOOR);
    }

    const wallH = Math.min(height, FLOOR);
    addMesh(group, box(spec.w, wallH, wallT), wallMat, 0, wallH / 2, -spec.d / 2 + wallT / 2, true);
    localSolid(-spec.w / 2, spec.w / 2, -spec.d / 2, -spec.d / 2 + wallT, wallH);
    addMesh(group, box(wallT, wallH, spec.d), wallMat, -spec.w / 2 + wallT / 2, wallH / 2, 0, true);
    localSolid(-spec.w / 2, -spec.w / 2 + wallT, -spec.d / 2, spec.d / 2, wallH);
    addMesh(group, box(wallT, wallH, spec.d), wallMat, spec.w / 2 - wallT / 2, wallH / 2, 0, true);
    localSolid(spec.w / 2 - wallT, spec.w / 2, -spec.d / 2, spec.d / 2, wallH);
    addMesh(group, box(spec.w + 0.08, 0.22, spec.d + 0.08), concreteLooks[3], 0, 0.11, 0, true);

    const trim = material(spec.trim || '#f3eee4', 0.78);
    if (spec.floors > 1) {
      addMesh(group, box(spec.w + 0.04, 0.1, spec.d + 0.04), trim, 0, FLOOR, 0, false);
    }
    const corner = 0.14;
    addMesh(group, box(corner, height, corner), trim, -spec.w / 2, height / 2, spec.d / 2, false);
    addMesh(group, box(corner, height, corner), trim, spec.w / 2, height / 2, spec.d / 2, false);
    addMesh(group, box(corner, height, corner), trim, -spec.w / 2, height / 2, -spec.d / 2, false);
    addMesh(group, box(corner, height, corner), trim, spec.w / 2, height / 2, -spec.d / 2, false);

    const roofY = height + 0.12;
    if (spec.rebar) {
      addMesh(group, box(spec.w + 0.16, 0.14, spec.d + 0.16), concreteLooks[2], 0, roofY, 0, true);
      addMesh(group, box(spec.w + 0.2, 0.4, 0.12), concreteLooks[1], 0, roofY + 0.24, spec.d / 2, false);
      addMesh(group, box(spec.w + 0.2, 0.4, 0.12), concreteLooks[1], 0, roofY + 0.24, -spec.d / 2, false);
      for (const [rx, rz] of [[-spec.w / 3, spec.d / 4], [spec.w / 5, -spec.d / 5], [spec.w / 3, spec.d / 6], [-spec.w / 5, -spec.d / 3]]) {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.85, 4), trimMetal);
        rod.position.set(rx, roofY + 0.5, rz);
        rod.castShadow = true;
        group.add(rod);
      }
    } else {
      const roof = addMesh(group, box(spec.w + 0.55, 0.07, spec.d + 0.7), metalRoof(spec.roof), 0, roofY + 0.16, 0, true);
      roof.rotation.x = facingNorth ? -0.07 : 0.07;
    }

    if (spec.tank) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.7, 12), material('#1c1e20', 0.55, 0.15));
      tank.position.set(spec.w * 0.28, roofY + 0.5, -spec.d * 0.2);
      tank.castShadow = true;
      group.add(tank);
    }

    const front = spec.d / 2;
    const openings = spec.openings || (spec.shop ? [{ x: spec.doorX || 0, ...spec.shop }] : []);
    const gaps = openings.length
      ? openings.map((opening) => ({ x: opening.x, half: 0.98 }))
      : [{ x: spec.doorX || 0, half: 0.64 }];
    const frontZ0 = front - wallT;
    let cursor = -spec.w / 2;
    const sortedGaps = [...gaps].sort((a, b) => a.x - b.x);
    for (const gap of sortedGaps) {
      const left = gap.x - gap.half;
      const right = gap.x + gap.half;
      if (left > cursor + 0.08) {
        addMesh(group, box(left - cursor, wallH, wallT), wallMat, (cursor + left) / 2, wallH / 2, front - wallT / 2, true);
        localSolid(cursor, left, frontZ0, front, wallH);
      }
      cursor = Math.max(cursor, right);
    }
    if (spec.w / 2 > cursor + 0.08) {
      addMesh(group, box(spec.w / 2 - cursor, wallH, wallT), wallMat, (cursor + spec.w / 2) / 2, wallH / 2, front - wallT / 2, true);
      localSolid(cursor, spec.w / 2, frontZ0, front, wallH);
    }
    addMesh(group, box(spec.w - 0.5, 0.05, spec.d - 0.55), material('#efe6d4', 0.92), 0, 0.14, -0.12, false);
    addMesh(group, box(spec.w - 0.5, 0.05, spec.d - 0.55), concreteLooks[0], 0, 2.88, -0.08, false);
    const lamp = new THREE.PointLight(0xffe0bf, 1.8, 7, 2);
    lamp.position.set(0, 2.35, 0);
    group.add(lamp);
    if (!openings.length) {
      const tableX = -spec.w * 0.16;
      const tableZ = -spec.d * 0.18;
      addMesh(group, box(1.2, 0.72, 0.62), material('#8d5a34', 0.78), tableX, 0.5, tableZ, true);
      localSolid(tableX - 0.6, tableX + 0.6, tableZ - 0.31, tableZ + 0.31, 0.9);
    }

    if (openings.length) {
      for (const opening of openings) {
        addOpening(group, opening.x, front, opening.text, opening.awning, spec.door || '#245c38');
      }
    } else {
      const doorX = spec.doorX || 0;
      const hinge = addDoor(group, doorX, front, spec.door || '#245c38');
      const outside = toWorld(doorX, front + 0.95);
      const collider = localSolid(doorX - 0.46, doorX + 0.46, front - 0.02, front + 0.16, 2.25);
      world.doors.push({ x: outside.x, z: outside.z, hinge, collider, open: false });
    }

    if (spec.school) {
      const sign = textures.signTexture('LEKÒL STE-ANNE', '#f4f7fb', '#1d4e79');
      addMesh(group, box(3.1, 0.55, 0.05), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.7 }), 0, 2.7, front + 0.08, false);
    }

    const blocked = new Set(openings.map((opening) => opening.x));
    for (let floor = 0; floor < spec.floors; floor++) {
      const y = floor * FLOOR + 1.5;
      const margin = 0.85;
      for (let x = -spec.w / 2 + margin; x <= spec.w / 2 - margin + 0.01; x += 1.65) {
        const nearDoor = floor === 0 && (Math.abs(x - (spec.doorX || 0)) < 0.95 || [...blocked].some((door) => Math.abs(x - door) < 1.15));
        if (nearDoor) continue;
        addWindow(group, x, y, front, 0.78, 1.02, spec.bars !== false, floor === 1 ? spec.trim : null);
      }
      for (const side of [-1, 1]) {
        const xFace = side * spec.w / 2;
        addMesh(group, box(0.05, 1.05, 0.84), material('#f4f0e8', 0.75), xFace + side * 0.03, y, 0, false);
        addMesh(group, box(0.03, 0.9, 0.68), glass, xFace + side * 0.02, y, 0, false);
        addMesh(group, box(0.02, 0.86, 0.02), trimMetal, xFace + side * 0.05, y, 0, false);
        addMesh(group, box(0.02, 0.86, 0.02), trimMetal, xFace + side * 0.05, y, 0.22, false);
        addMesh(group, box(0.02, 0.86, 0.02), trimMetal, xFace + side * 0.05, y, -0.22, false);
      }
    }

    if (spec.balcony && spec.floors > 1) {
      addMesh(group, box(spec.w * 0.62, 0.08, 0.85), concreteLooks[0], 0, FLOOR + 0.06, front + 0.38, true);
      addMesh(group, box(spec.w * 0.62, 0.55, 0.04), trimMetal, 0, FLOOR + 0.4, front + 0.76, false);
      for (let i = -2; i <= 2; i++) {
        addMesh(group, box(0.035, 0.5, 0.035), trimMetal, i * spec.w * 0.12, FLOOR + 0.35, front + 0.76, false);
      }
    }

    if (spec.number) {
      const plate = textures.signTexture(spec.number, '#f3efe6', '#243028');
      addMesh(group, box(0.38, 0.28, 0.03), new THREE.MeshStandardMaterial({ map: plate, roughness: 0.8 }), (spec.doorX || 0) + 0.7, 1.55, front + 0.08, false);
    }
  }

  const buildings = [
    { x: -27, w: 9.4, d: 8.0, floors: 2, rot: Math.PI, frontZ: 8.15, color: '#c56b48', trim: '#f4e7d2', door: '#1c6e74', roof: '#c5c7c4', balcony: true, tank: true, number: '18' },
    { x: -7.4, w: 7.5, d: 7.2, floors: 1, rot: Math.PI, frontZ: 6.2, color: '#f2e4c6', trim: '#2f6b45', door: '#2f6b45', roof: '#8a4034', number: '24', shop: { x: 0, text: 'TI BOUTIK', awning: ['#f7f3ea', '#b42318'] } },
    { x: 3.5, w: 7.8, d: 8.2, floors: 2, rot: Math.PI, frontZ: 8.25, color: '#3d7ea6', trim: '#f7f4ee', door: '#f4f1ea', roof: '#aeb4b8', balcony: true, tank: true, number: '31' },
    { x: 15.5, w: 4.5, d: 6.2, floors: 1, rot: Math.PI, frontZ: 6.2, color: '#ddd6cb', trim: '#8aa0ad', door: '#2a4f66', roof: '#3c6f93', number: '36' },
    { x: 25.2, w: 10.2, d: 8.8, floors: 2, rot: Math.PI, frontZ: 6.25, color: '#e0d9cc', trim: '#c9c2b4', door: '#355e49', roof: '#b7b8b4', rebar: true, tank: true, number: '40' },
    { x: -27.2, w: 9.2, d: 7.6, floors: 1, rot: 0, frontZ: -6.15, color: '#e4c15c', trim: '#f7f1e2', door: '#7a2f2a', roof: '#3e6848', tank: true, number: '17' },
    { x: -8.7, w: 6.3, d: 7.3, floors: 2, rot: 0, frontZ: -6.15, color: '#f6f2ea', trim: '#1e4f78', door: '#1e4f78', roof: '#9aa0a4', tank: true, bars: true, number: '9' },
    { x: 4.5, w: 6.3, d: 7.1, floors: 1, rot: 0, frontZ: -6.15, color: '#f7f8f6', trim: '#2c6b4e', door: '#2c6b4e', roof: '#8d9094', number: '12', shop: { x: 0, text: 'FAMASI', awning: ['#f4fbf6', '#2c6b4e'] } },
    { x: 23.6, w: 11.2, d: 8.0, floors: 2, rot: 0, frontZ: -6.2, color: '#d15d6c', trim: '#f3e2b0', door: '#f6f1e4', roof: '#8d9094', balcony: true, bars: true, number: '21' },
    { x: -26.4, w: 11.5, d: 7.4, floors: 1, rot: 0, frontZ: -20.35, color: '#f4f0e6', trim: '#245a86', door: '#245a86', roof: '#b7b8b4', school: true, number: '2' },
    {
      x: -4.6, w: 12.6, d: 7.2, floors: 1, rot: 0, frontZ: -20.35, color: '#f7f3ea', trim: '#1f4e79', door: '#1f4e79', roof: '#a33b32',
      openings: [
        { x: -2.4, text: 'GLAS', awning: ['#fff8ee', '#d24a3a'] },
        { x: 2.3, text: 'TELEFÒN', awning: ['#f3f7fb', '#1f4e79'] },
      ],
    },
    { x: 5.4, w: 5.6, d: 7.0, floors: 1, rot: 0, frontZ: -20.35, color: '#7eaa6a', trim: '#f6f3ea', door: '#f4f1ea', roof: '#8a4034', number: '5' },
    { x: 14.7, w: 4.8, d: 7.0, floors: 1, rot: 0, frontZ: -20.35, color: '#e7d3a1', trim: '#6b3a32', door: '#6b3a32', roof: '#c5c7c4', number: '6' },
    { x: 23.8, w: 11.2, d: 8.0, floors: 2, rot: 0, frontZ: -20.4, color: '#ead7b4', trim: '#f7f4ee', door: '#2f5d4a', roof: '#6e8ea6', rebar: true, number: '8' },
  ];

  for (const spec of buildings) addBuilding(spec);

  progress(58, 'Raising the houses');
  await wait();

  function wallX(x0, x1, z, height, gapCenter = null, gapWidth = 1.2, open = false) {
    const thick = 0.16;
    const segments = [];
    if (gapCenter === null) segments.push([x0, x1]);
    else {
      const left = gapCenter - gapWidth / 2;
      const right = gapCenter + gapWidth / 2;
      if (left - x0 > 0.2) segments.push([x0, left]);
      if (x1 - right > 0.2) segments.push([right, x1]);
      addGate(gapCenter, z, gapWidth, open);
      if (!open) solid(world, left, right, z - 0.08, z + 0.08, height);
    }
    for (const [a, b] of segments) {
      const width = b - a;
      addMesh(scene, box(width, height, thick), concreteLooks[2], (a + b) / 2, height / 2, z, true);
      solid(world, a, b, z - thick / 2, z + thick / 2, height);
      for (let x = a + 0.4; x < b; x += 2.15) {
        addMesh(scene, box(0.28, height + 0.28, 0.28), concreteLooks[0], x, (height + 0.28) / 2, z, true);
      }
    }
  }

  function wallZ(z0, z1, x, height) {
    const thick = 0.16;
    const depth = z1 - z0;
    addMesh(scene, box(thick, height, depth), concreteLooks[2], x, height / 2, (z0 + z1) / 2, true);
    solid(world, x - thick / 2, x + thick / 2, z0, z1, height);
    for (let z = z0 + 0.4; z < z1; z += 2.15) {
      addMesh(scene, box(0.28, height + 0.28, 0.28), concreteLooks[0], x, (height + 0.28) / 2, z, true);
    }
  }

  function addGate(x, z, width, open) {
    const gate = new THREE.Group();
    const hinge = open ? -width / 2 : 0;
    gate.position.set(x + (open ? -width / 2 : 0), 0, z);
    if (open) gate.rotation.y = -0.95;
    const frame = material('#3d4a42', 0.5, 0.25);
    addMesh(gate, box(width, 0.08, 0.04), frame, open ? width / 2 : 0, 1.55, 0, false);
    addMesh(gate, box(width, 0.08, 0.04), frame, open ? width / 2 : 0, 0.12, 0, false);
    const bars = open ? 4 : 6;
    for (let i = 0; i < bars; i++) {
      const px = (open ? 0.12 : -width / 2 + 0.1) + i * ((width - 0.2) / (bars - 1));
      addMesh(gate, box(0.035, 1.5, 0.03), frame, px, 0.82, 0, false);
    }
    scene.add(gate);
    return hinge;
  }

  wallX(-32.1, -22.3, 6.08, 1.65, -27, 1.15, false);
  wallX(-0.6, 7.5, 6.08, 1.65, 2.2, 1.15, true);
  wallX(-5.6, 1.4, -13.55, 1.55, -2.1, 1.2, true);
  wallX(-34.2, 33.6, 17.2, 2.15);
  wallX(-34.2, 33.6, -29.3, 2.15);
  wallZ(-29.3, 17.2, -34.2, 2.15);
  wallZ(-29.3, 17.2, 33.6, 2.15);

  function pole(x, z) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 7.1, 6), concreteLooks[3]);
    post.position.set(x, 3.55, z);
    post.castShadow = true;
    post.receiveShadow = true;
    scene.add(post);
    addMesh(scene, box(0.7, 0.08, 0.08), trimMetal, x, 6.55, z, false);
    solid(world, x - 0.14, x + 0.14, z - 0.14, z + 0.14, 7);
  }

  function cable(a, b, y, sag) {
    const start = new THREE.Vector3(a[0], y, a[1]);
    const end = new THREE.Vector3(b[0], y, b[1]);
    const mid = start.clone().lerp(end, 0.5);
    mid.y -= sag;
    const curve = new THREE.CatmullRomCurve3([start, mid, end]);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 7, 0.012, 4, false), wireMat);
    scene.add(mesh);
  }

  const lines = [
    [[-30, 4.7], [-20, 4.7], [-6, 4.7], [6, 4.7], [18, 4.7], [30, 4.7]],
    [[-30, -4.7], [-20, -4.7], [-6, -4.7], [6, -4.7], [18, -4.7], [30, -4.7]],
    [[-18.5, 6.2], [-18.5, -5.4], [-18.5, -13.2], [-18.5, -22.4]],
  ];
  for (const line of lines) {
    for (const point of line) pole(point[0], point[1]);
    for (let i = 0; i < line.length - 1; i++) {
      cable(line[i], line[i + 1], 6.55, 0.45);
      cable(line[i], line[i + 1], 6.28, 0.62);
      cable(line[i], line[i + 1], 6.02, 0.38);
    }
  }
  cable([-6, 4.7], [-6, -4.7], 6.4, 0.7);
  cable([18, 4.7], [18, -4.7], 6.15, 0.85);

  function palm(x, z, scale) {
    const height = 5.8 * scale;
    let py = 0;
    for (let i = 0; i < 4; i++) {
      const seg = height / 4;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * scale, 0.13 * scale, seg, 5), bark);
      trunk.position.set(x + i * 0.05, py + seg / 2, z + i * 0.03);
      trunk.castShadow = true;
      scene.add(trunk);
      py += seg * 0.92;
    }
    const frond = new THREE.PlaneGeometry(0.42 * scale, 2.15 * scale);
    for (let i = 0; i < 7; i++) {
      const leaf = new THREE.Mesh(frond, leafMat);
      leaf.position.set(x + 0.18, py, z + 0.1);
      leaf.rotation.y = (i / 7) * Math.PI * 2;
      leaf.rotation.x = 0.85;
      leaf.castShadow = true;
      scene.add(leaf);
    }
    solid(world, x - 0.25, x + 0.25, z - 0.25, z + 0.25, 2);
  }

  function mango(x, z, scale) {
    const height = 2.3 * scale;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * scale, 0.2 * scale, height, 6), bark);
    trunk.position.set(x, height / 2, z);
    trunk.castShadow = true;
    scene.add(trunk);
    const greens = ['#2f6a34', '#3e7d3a', '#275a2e', '#4c8a3e'];
    const puffs = [[0, 0.3, 0, 1.5], [0.7, 0.1, 0.3, 1.15], [-0.6, 0.2, -0.2, 1.2], [0.2, -0.1, -0.7, 1.05], [0.1, 0.7, 0.2, 1.1]];
    for (const [ox, oy, oz, s] of puffs) {
      const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.9 * scale * s, 10, 8), material(greens[Math.abs(Math.round(ox * 10)) % 4], 1));
      canopy.position.set(x + ox * scale, height + 0.55 * scale + oy, z + oz * scale);
      canopy.scale.y = 0.72;
      canopy.castShadow = true;
      canopy.receiveShadow = true;
      scene.add(canopy);
    }
    for (let i = 0; i < 5; i++) {
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), material('#d06a2e', 0.6));
      fruit.position.set(x + Math.cos(i) * 0.5, height + 0.4, z + Math.sin(i) * 0.5);
      scene.add(fruit);
    }
    solid(world, x - 0.28, x + 0.28, z - 0.28, z + 0.28, 2.2);
  }

  function banana(x, z) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.6, 5), material('#6d8a45', 0.9));
    stem.position.set(x, 0.8, z);
    stem.castShadow = true;
    scene.add(stem);
    const leafGeo = new THREE.PlaneGeometry(0.7, 2.1);
    const leaf = new THREE.MeshStandardMaterial({ color: '#7cb342', roughness: 0.85, side: THREE.DoubleSide });
    for (let i = 0; i < 6; i++) {
      const frond = new THREE.Mesh(leafGeo, leaf);
      frond.position.set(x, 1.7, z);
      frond.rotation.y = (i / 6) * Math.PI * 2;
      frond.rotation.z = 0.9;
      frond.rotation.x = 0.3;
      frond.castShadow = true;
      scene.add(frond);
    }
  }

  function bougainvillea(x, z, rot) {
    const group = new THREE.Group();
    group.position.set(x, 1.3, z);
    group.rotation.y = rot;
    const colors = ['#c43b6e', '#a12d58', '#3f7a3a', '#d85a88'];
    for (let i = 0; i < 16; i++) {
      const petal = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.2), material(colors[i % 4], 0.7));
      petal.position.set((i % 4) * 0.18 - 0.3, Math.floor(i / 4) * 0.22, 0);
      petal.rotation.z = i;
      group.add(petal);
    }
    scene.add(group);
  }

  palm(-2.1, -10.1, 1.05);
  palm(29.2, -4.3, 0.9);
  palm(-31.5, -4.6, 0.85);
  mango(-21.6, -4.55, 1.15);
  mango(8.8, 4.7, 0.95);
  mango(-14.2, -21.2, 1);
  banana(-4.6, -11.6);
  banana(30.4, -22.8);
  bougainvillea(-22.4, 6.2, 0);
  bougainvillea(7.4, 6.2, Math.PI);

  function stall(x, z) {
    const wood = material('#8a6240', 0.85);
    const tarp = patterned(textures.awningTexture('#f2efe6', '#c4473a'), 1, 1, '#ffffff', 0.7);
    for (const [ox, oz] of [[-0.7, -0.45], [0.7, -0.45], [-0.7, 0.45], [0.7, 0.45]]) {
      addMesh(scene, box(0.08, 2.1, 0.08), wood, x + ox, 1.05, z + oz, true);
    }
    const roof = addMesh(scene, box(1.8, 0.05, 1.25), tarp, x, 2.15, z, true);
    roof.rotation.z = 0.08;
    addMesh(scene, box(1.5, 0.08, 0.55), wood, x, 0.92, z + 0.15, true);
    const sign = textures.signTexture('MANJE', '#f6f1e6', '#7a2e24');
    addMesh(scene, box(1.1, 0.32, 0.04), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.75 }), x, 1.7, z + 0.62, false);
    solid(world, x - 0.8, x + 0.8, z - 0.5, z + 0.5, 2.2);
  }
  stall(20.4, 5.05);

  addMesh(scene, box(0.7, 0.45, 1.1), material('#6d5136', 0.8), -4.2, 0.4, 4.55, true);
  addMesh(scene, box(0.08, 0.35, 0.08), material('#6d5136', 0.8), -4.5, 0.2, 4.95, false);
  addMesh(scene, box(0.08, 0.35, 0.08), material('#6d5136', 0.8), -3.9, 0.2, 4.95, false);
  solid(world, -4.7, -3.7, 4.1, 5.05, 1);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.72, 10), material('#1e4f86', 0.45, 0.1));
  barrel.position.set(-3.4, 0.36, -9.4);
  barrel.castShadow = true;
  scene.add(barrel);
  solid(world, -3.7, -3.1, -9.7, -9.1, 0.8);

  function chair(x, z, rot) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rot;
    const plastic = material('#1f5f86', 0.35, 0.05);
    addMesh(group, box(0.38, 0.04, 0.38), plastic, 0, 0.42, 0, true);
    addMesh(group, box(0.38, 0.4, 0.04), plastic, 0, 0.62, -0.17, true);
    for (const [ox, oz] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]]) {
      addMesh(group, box(0.04, 0.4, 0.04), plastic, ox, 0.2, oz, false);
    }
    scene.add(group);
  }
  chair(-1.2, -9.2, 0.4);
  chair(-0.4, -8.5, 2.2);
  chair(0.5, -9.6, -0.6);

  function cloth(x1, y1, z1, x2, y2, z2, color) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dz = z2 - z1;
    const length = Math.hypot(dx, dy, dz);
    const fabric = addMesh(scene, box(length, 0.5, 0.03), material(color, 0.85), (x1 + x2) / 2, (y1 + y2) / 2 - 0.15, (z1 + z2) / 2, false);
    fabric.rotation.y = Math.atan2(dx, dz);
  }
  addMesh(scene, box(0.06, 1.7, 0.06), material('#d8d2c6', 0.8), -5.2, 0.85, -8.2, true);
  addMesh(scene, box(0.06, 1.7, 0.06), material('#d8d2c6', 0.8), -5.2, 0.85, -11.4, true);
  cloth(-5.2, 1.6, -8.2, -5.2, 1.45, -9.2, '#f4f4f2');
  cloth(-5.2, 1.55, -9.5, -5.2, 1.4, -10.5, '#c4473a');
  cloth(-5.2, 1.5, -10.6, -5.2, 1.42, -11.4, '#1f4e79');

  function plant(x, z) {
    addMesh(scene, new THREE.CylinderGeometry(0.12, 0.14, 0.22, 8), material('#b08a3c', 0.7), x, 0.11, z, false);
    addMesh(scene, new THREE.SphereGeometry(0.2, 8, 6), material('#3f8a3a', 0.9), x, 0.38, z, true);
  }
  plant(-10.6, 5.15);
  plant(6.8, -5.2);
  plant(-22.8, -5.15);
  plant(26.5, 5.0);

  const street = textures.signTexture('RUE STE-ANNE', '#1d4e79', '#f4f7fb');
  addMesh(scene, box(1.35, 0.32, 0.04), new THREE.MeshStandardMaterial({ map: street, roughness: 0.6 }), -20.2, 2.4, 5.35, false);
  const streetSouth = textures.signTexture('RUE DES MANGUIERS', '#1d4e79', '#f4f7fb');
  addMesh(scene, box(2.15, 0.32, 0.04), new THREE.MeshStandardMaterial({ map: streetSouth, roughness: 0.6 }), -12.5, 2.15, -14.55, false);

  function distant(x, z, w, d, floors, color, roof) {
    const height = floors * 2.9;
    addMesh(scene, box(w, height, d), plaster(color, w), x, height / 2, z, false);
    addMesh(scene, box(w + 0.3, 0.08, d + 0.3), metalRoof(roof), x, height + 0.08, z, false);
  }
  const far = [
    [-28, 22, 10, 8, 2, '#d07a52', '#b7b8b4'],
    [-12, 23, 9, 8, 1, '#f0e2c2', '#8a4034'],
    [2, 24, 8, 7, 2, '#3f7ea6', '#aeb4b8'],
    [16, 22.5, 7, 8, 2, '#e4c15c', '#3e6848'],
    [28, 23, 9, 8, 1, '#f6f2ea', '#6e8ea6'],
    [-24, -34, 11, 7, 1, '#c56b48', '#8a4034'],
    [-6, -35, 10, 7, 2, '#d15d6c', '#9aa0a4'],
    [14, -34, 12, 8, 1, '#e0d9cc', '#3c6f93'],
    [30, -33, 8, 7, 2, '#3d7ea6', '#c5c7c4'],
    [40, 4, 7, 10, 2, '#ead7b4', '#8a4034'],
    [41, -16, 7, 9, 1, '#f2e4c6', '#355e49'],
    [-42, 2, 7, 11, 2, '#7d9a62', '#b7b8b4'],
    [-41, -18, 7, 8, 1, '#c9c3b4', '#6e8ea6'],
  ];
  for (const [x, z, w, d, floors, color, roofColor] of far) distant(x, z, w, d, floors, color, roofColor);

  function ridge(z, rise, tint) {
    const geometry = new THREE.PlaneGeometry(460, 150, 36, 8);
    geometry.rotateX(-Math.PI / 2);
    const position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i);
      const localZ = position.getZ(i);
      const height = (Math.sin(x * 0.018) * 6 + Math.cos(x * 0.007) * 12 + Math.sin(localZ * 0.05) * 4) * rise;
      position.setY(i, Math.max(0, height));
    }
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material(tint, 1));
    mesh.position.set(0, 0, z);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  ridge(150, 1.4, '#7d8458');
  ridge(-160, 1.1, '#8a7d5c');

  const yard = patterned(textures.concrete, 3, 3, '#e7dfd2', 0.95);
  addMesh(scene, box(7.4, 0.04, 6.6), yard, -2.1, 0.04, -9.8, false);
  world.surfaces.push({ minX: -5.8, maxX: 1.6, minZ: -13.2, maxZ: -6.4, y: 0.045 });

  progress(86, 'Planting the courtyard');
  await wait();
  return world;
}
