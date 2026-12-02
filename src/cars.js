import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { resolveCircle, sampleHeight } from './collision.js';
import { asset } from './asset.js';

const MODELS = [
  { file: 'sedan-sports.glb', name: 'Sport', color: '#b43333' },
  { file: 'hatchback-sports.glb', name: 'Coupé', color: '#2c3138' },
  { file: 'suv-luxury.glb', name: 'SUV', color: '#c5bfb4' },
];

const SPOTS = [
  { x: -9, z: 2.35, yaw: Math.PI / 2 },
  { x: 7.5, z: -2.35, yaw: -Math.PI / 2 },
  { x: 19, z: 2.35, yaw: Math.PI / 2 },
];

function paint(model, color) {
  const tint = new THREE.Color(color);
  model.traverse((node) => {
    if (!node.isMesh || !node.material) return;
    const source = Array.isArray(node.material) ? node.material : [node.material];
    const next = source.map((material) => {
      const copy = material.clone();
      if (copy.color) copy.color.multiply(tint);
      return copy;
    });
    node.material = Array.isArray(node.material) ? next : next[0];
  });
}

function prepare(model) {
  model.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
  });
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  const length = Math.max(size.x, size.z);
  if (length > 0.01) model.scale.multiplyScalar(4.35 / length);
  if (size.x > size.z) model.rotation.y = Math.PI / 2;
  model.updateMatrixWorld(true);
  const grounded = new THREE.Box3().setFromObject(model);
  model.position.y -= grounded.min.y;
}

function syncBox(car) {
  const forward = Math.abs(Math.cos(car.yaw)) ;
  const side = Math.abs(Math.sin(car.yaw));
  const halfL = 2.15 * forward + 0.95 * side;
  const halfW = 2.15 * side + 0.95 * forward;
  car.box.minX = car.x - halfW;
  car.box.maxX = car.x + halfW;
  car.box.minZ = car.z - halfL;
  car.box.maxZ = car.z + halfL;
  car.box.minY = 0.2;
  car.box.maxY = 1.5;
}

export async function createCars(scene, colliders, surfaces) {
  const loader = new GLTFLoader();
  const templates = [];
  for (const entry of MODELS) {
    const gltf = await loader.loadAsync(asset(`cars/${entry.file}`));
    prepare(gltf.scene);
    templates.push({ entry, scene: gltf.scene });
  }

  const cars = SPOTS.map((spot, index) => {
    const template = templates[index % templates.length];
    const model = template.scene.clone(true);
    paint(model, template.entry.color);
    const group = new THREE.Group();
    group.add(model);
    const car = {
      name: template.entry.name,
      group,
      x: spot.x,
      z: spot.z,
      yaw: spot.yaw,
      speed: 0,
      occupied: false,
      box: { minX: 0, maxX: 0, minZ: 0, maxZ: 0, minY: 0.2, maxY: 1.5, enabled: true, car: true },
    };
    syncBox(car);
    group.position.set(car.x, 0, car.z);
    group.rotation.y = car.yaw;
    scene.add(group);
    colliders.push(car.box);
    return car;
  });

  const probe = new THREE.Vector3();

  function nearest(x, z) {
    let best = null;
    let bestDist = 2.8;
    for (const car of cars) {
      if (car.occupied) continue;
      const dist = Math.hypot(x - car.x, z - car.z);
      if (dist < bestDist) {
        best = car;
        bestDist = dist;
      }
    }
    return best;
  }

  function enter(car) {
    car.occupied = true;
    car.box.enabled = false;
    car.speed = 0;
  }

  function exit(car, position) {
    car.occupied = false;
    car.speed = 0;
    const side = car.yaw + Math.PI / 2;
    position.x = car.x + Math.sin(side) * 2.3;
    position.z = car.z + Math.cos(side) * 2.3;
    resolveCircle(position, 0.46, colliders);
    position.y = sampleHeight(position.x, position.z, surfaces);
    syncBox(car);
    car.box.enabled = true;
  }

  function drive(car, dt, forwardHeld, backHeld, leftHeld, rightHeld) {
    const accel = (forwardHeld ? 18 : 0) - (backHeld ? 14 : 0);
    car.speed += accel * dt;
    const drag = forwardHeld || backHeld ? 0.55 : 2.4;
    car.speed *= Math.exp(-drag * dt);
    car.speed = THREE.MathUtils.clamp(car.speed, -6, 16);
    const steer = (leftHeld ? 1 : 0) - (rightHeld ? 1 : 0);
    if (Math.abs(car.speed) > 0.35) {
      car.yaw += steer * dt * 1.55 * Math.sign(car.speed);
    }
    probe.set(car.x, 0, car.z);
    probe.x += Math.sin(car.yaw) * car.speed * dt;
    probe.z += Math.cos(car.yaw) * car.speed * dt;
    resolveCircle(probe, 1.15, colliders);
    car.x = probe.x;
    car.z = probe.z;
    car.group.position.set(car.x, sampleHeight(car.x, car.z, surfaces), car.z);
    car.group.rotation.y = car.yaw;
  }

  return { cars, nearest, enter, exit, drive };
}
