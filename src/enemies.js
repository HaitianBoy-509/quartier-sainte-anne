import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { armBones, poseAim } from './hold.js';
import { asset } from './asset.js';
import { nearestHit, resolveCircle, sampleHeight } from './collision.js';

const TARGET_HEIGHT = 1.74;
const RADIUS = 0.4;
const SPAWNS = [
  [16, 7.2],
  [-18, -7],
  [10, -18],
  [-22, 10],
  [24, -12],
  [-6, 16],
];
const TINTS = [null, '#c9c3b4', '#9aa58a', '#ded6c8', '#8e9384', '#b7a98a'];

function fit(model) {
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const height = bounds.max.y - bounds.min.y;
  if (height > 0.01) model.scale.multiplyScalar(TARGET_HEIGHT / height);
  model.updateMatrixWorld(true);
  const grounded = new THREE.Box3().setFromObject(model);
  model.position.y -= grounded.min.y;
}

function tint(model, color) {
  if (!color) return;
  model.traverse((node) => {
    if (!node.isMesh || !node.material) return;
    const source = Array.isArray(node.material) ? node.material : [node.material];
    const next = source.map((material) => {
      const copy = material.clone();
      if (copy.color) copy.color.multiply(new THREE.Color(color));
      return copy;
    });
    node.material = Array.isArray(node.material) ? next : next[0];
  });
}

function prepareRifle(model) {
  const length = 0.9;
  model.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
  });
  model.updateMatrixWorld(true);
  const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  if (size.y >= size.x && size.y >= size.z) model.rotation.x = -Math.PI / 2;
  else if (size.z >= size.x && size.z >= size.y) model.rotation.y = Math.PI / 2;
  model.updateMatrixWorld(true);
  const longest = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  const span = Math.max(longest.x, longest.y, longest.z);
  if (span > 0) model.scale.multiplyScalar(length / span);
  const axis = new THREE.Vector3(
    longest.x >= longest.y && longest.x >= longest.z ? 1 : 0,
    longest.y >= longest.x && longest.y >= longest.z ? 1 : 0,
    longest.z >= longest.x && longest.z >= longest.y ? 1 : 0,
  );
  model.userData.localBarrel = axis.applyQuaternion(model.quaternion.clone().invert()).toArray();
  model.userData.length = length;
  model.userData.twoHanded = true;
}

function muzzleOf(soldier) {
  const point = new THREE.Vector3();
  if (soldier.bones.handR) soldier.bones.handR.getWorldPosition(point);
  else point.copy(soldier.group.position).setY(soldier.group.position.y + 1.3);
  const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(soldier.group.quaternion);
  forward.y = -0.04;
  forward.normalize();
  return point.addScaledVector(forward, 0.72);
}

function makeBar() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 8;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
  sprite.scale.set(0.72, 0.09, 1);
  sprite.position.y = 2.05;
  sprite.visible = false;
  return { sprite, canvas, texture, ctx: canvas.getContext('2d') };
}

function paintBar(soldier) {
  const { ctx, canvas, texture, sprite } = soldier.bar;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'rgba(12, 8, 6, 0.7)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const ratio = Math.max(0, soldier.health) / 50;
  ctx.fillStyle = ratio < 0.35 ? '#e23b2f' : '#e08a4a';
  ctx.fillRect(1, 1, (canvas.width - 2) * ratio, canvas.height - 2);
  texture.needsUpdate = true;
  sprite.visible = soldier.alive && soldier.health < 50;
}

function paintHit(soldier, amount) {
  if (amount <= 0) {
    if (!soldier.flashing) return;
    soldier.flashing = false;
    for (const mat of soldier.mats) {
      if (mat.emissive) mat.emissive.setRGB(0, 0, 0);
    }
    return;
  }
  soldier.flashing = true;
  for (const mat of soldier.mats) {
    if (mat.emissive) mat.emissive.setRGB(amount, amount * 0.4, amount * 0.28);
  }
}

function standingWalk(idleClip, walkClip) {
  const idleHipRot = idleClip.tracks.find((track) => track.name.includes('Hips') && track.name.endsWith('.quaternion'));
  const idleHipPos = idleClip.tracks.find((track) => track.name.includes('Hips') && track.name.endsWith('.position'));
  const standRot = idleHipRot ? idleHipRot.values.slice(0, 4) : null;
  const standPos = idleHipPos ? idleHipPos.values.slice(0, 3) : null;
  const tracks = walkClip.tracks.map((track) => {
    if (standRot && track.name.includes('Hips') && track.name.endsWith('.quaternion')) {
      const values = new Float32Array(track.times.length * 4);
      for (let i = 0; i < track.times.length; i += 1) values.set(standRot, i * 4);
      return new THREE.QuaternionKeyframeTrack(track.name, Array.from(track.times), values);
    }
    if (standPos && track.name.includes('Hips') && track.name.endsWith('.position')) {
      const values = new Float32Array(track.times.length * 3);
      for (let i = 0; i < track.times.length; i += 1) values.set(standPos, i * 3);
      return new THREE.VectorKeyframeTrack(track.name, Array.from(track.times), values);
    }
    return track;
  });
  return new THREE.AnimationClip('SoldierSteps', walkClip.duration, tracks);
}

function play(soldier, action) {
  if (!action || soldier.current === action) return;
  action.reset().fadeIn(0.18).play();
  if (soldier.current) soldier.current.fadeOut(0.18);
  soldier.current = action;
}

export async function createEnemies(scene, colliders, surfaces) {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(asset('characters/Soldier.glb'));
  const rifleGltf = await loader.loadAsync(asset('weapons/rifle.glb'));
  prepareRifle(rifleGltf.scene);
  const idleClip = gltf.animations.find((clip) => clip.name.toLowerCase() === 'idle') || gltf.animations[0];
  const walkSource = gltf.animations.find((clip) => clip.name.toLowerCase() === 'walk');
  const walkClip = walkSource ? standingWalk(idleClip, walkSource) : idleClip;
  const soldiers = [];
  const chest = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const flashGeometry = new THREE.SphereGeometry(0.16, 8, 8);

  SPAWNS.forEach((spot, index) => {
    const model = cloneSkeleton(gltf.scene);
    model.rotation.y = Math.PI;
    model.traverse((node) => {
      if (!node.isMesh && !node.isSkinnedMesh) return;
      node.castShadow = true;
      node.receiveShadow = true;
      node.frustumCulled = false;
    });
    tint(model, TINTS[index]);
    fit(model);
    const mats = [];
    model.traverse((node) => {
      if (!node.isMesh || !node.material) return;
      const list = Array.isArray(node.material) ? node.material : [node.material];
      for (const mat of list) mats.push(mat);
    });
    const rifle = rifleGltf.scene.clone(true);
    rifle.userData.localBarrel = rifleGltf.scene.userData.localBarrel;
    rifle.userData.length = rifleGltf.scene.userData.length;
    rifle.userData.twoHanded = true;
    const muzzle = new THREE.Mesh(
      flashGeometry,
      new THREE.MeshBasicMaterial({ color: 0xffe08a }),
    );
    muzzle.visible = false;
    scene.add(muzzle);
    const mixer = new THREE.AnimationMixer(model);
    const idle = mixer.clipAction(idleClip);
    const walk = mixer.clipAction(walkClip);
    walk.timeScale = 1.2;
    idle.play();
    const group = new THREE.Group();
    group.add(model);
    const bar = makeBar();
    group.add(bar.sprite);
    group.position.set(spot[0], 0, spot[1]);
    scene.add(group);
    soldiers.push({
      group,
      model,
      mixer,
      idle,
      walk,
      current: idle,
      bones: armBones(model),
      rifle,
      muzzle,
      mats,
      bar,
      flashing: false,
      kick: 0,
      flash: 0,
      hit: 0,
      health: 50,
      cooldown: 0.4 + index * 0.25,
      alive: true,
      dying: 0,
      fallFrom: null,
      fallTo: null,
      ranged: true,
      respawn: 0,
      home: spot,
    });
  });

  function placeFar(soldier, player) {
    let best = soldier.home;
    let bestDist = -1;
    for (const spot of SPAWNS) {
      const dist = Math.hypot(spot[0] - player.x, spot[1] - player.z);
      if (dist > bestDist) {
        bestDist = dist;
        best = spot;
      }
    }
    soldier.group.position.set(best[0], 0, best[1]);
    soldier.group.rotation.set(0, 0, 0);
    soldier.health = 50;
    soldier.alive = true;
    soldier.dying = 0;
    soldier.fallFrom = null;
    soldier.fallTo = null;
    soldier.group.visible = true;
    soldier.cooldown = 0.6;
    soldier.kick = 0;
    soldier.flash = 0;
    soldier.hit = 0;
    soldier.muzzle.visible = false;
    paintHit(soldier, 0);
    paintBar(soldier);
  }

  function ray(origin, direction, maxDistance) {
    let best = null;
    let bestT = maxDistance;
    for (const soldier of soldiers) {
      if (!soldier.alive) continue;
      const center = soldier.group.position;
      const ox = origin.x - center.x;
      const oy = origin.y - (center.y + 1.05);
      const oz = origin.z - center.z;
      const b = ox * direction.x + oy * direction.y + oz * direction.z;
      const c = ox * ox + oy * oy + oz * oz - 0.42 * 0.42;
      const disc = b * b - c;
      if (disc < 0) continue;
      const t = -b - Math.sqrt(disc);
      if (t < 0 || t > bestT) continue;
      bestT = t;
      best = soldier;
    }
    return best;
  }

  function hurt(soldier, amount) {
    if (!soldier.alive) return false;
    soldier.health -= amount;
    soldier.hit = 0.28;
    paintBar(soldier);
    if (soldier.health > 0) return false;
    soldier.alive = false;
    soldier.dying = 0.75;
    soldier.fallFrom = soldier.group.quaternion.clone();
    soldier.fallTo = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(1.15, soldier.group.rotation.y, 0, 'YXZ'),
    );
    soldier.muzzle.visible = false;
    soldier.bar.sprite.visible = false;
    if (soldier.rifle.parent) soldier.rifle.removeFromParent();
    return true;
  }

  function update(dt, player) {
    const attacks = [];
    for (const soldier of soldiers) {
      if (!soldier.alive) {
        if (soldier.dying > 0) {
          soldier.dying -= dt;
          const t = Math.min(1, 1 - soldier.dying / 0.75);
          soldier.group.quaternion.slerpQuaternions(soldier.fallFrom, soldier.fallTo, t * t);
          if (soldier.dying <= 0) {
            soldier.group.visible = false;
            soldier.respawn = 5.5;
          }
        } else {
          soldier.respawn -= dt;
          if (soldier.respawn <= 0) placeFar(soldier, player);
        }
        continue;
      }
      const position = soldier.group.position;
      const dx = player.x - position.x;
      const dz = player.z - position.z;
      const distance = Math.hypot(dx, dz) || 0.001;
      soldier.cooldown = Math.max(0, soldier.cooldown - dt);
      const face = Math.atan2(dx, dz);
      let turn = face - soldier.group.rotation.y;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      soldier.group.rotation.y += turn * Math.min(1, dt * 8);

      if (distance > 1.25) {
        const step = Math.min(2.45 * dt, distance - 1.1);
        position.x += (dx / distance) * step;
        position.z += (dz / distance) * step;
        if (soldier.hit > 0.12) {
          position.x -= (dx / distance) * 2.4 * dt;
          position.z -= (dz / distance) * 2.4 * dt;
        }
        resolveCircle(position, RADIUS, colliders);
        position.y = sampleHeight(position.x, position.z, surfaces);
      }
      play(soldier, distance > 1.25 ? soldier.walk : soldier.idle);
      soldier.mixer.update(dt);
      soldier.kick = Math.max(0, soldier.kick - dt * 7);

      chest.set(position.x, position.y + 1.35, position.z);
      aim.set(player.x - chest.x, (player.y + 1.2) - chest.y, player.z - chest.z);
      const reach = aim.length();
      if (reach > 0.2) aim.multiplyScalar(1 / reach);
      const blocked = nearestHit(chest, aim, colliders, reach);
      const clear = blocked === null || blocked > reach - 0.35;
      soldier.clear = clear;
      soldier.distance = distance;
      if (clear && distance < 16) poseAim(soldier, soldier.rifle, soldier.group);
      else if (soldier.rifle.parent) soldier.rifle.removeFromParent();

      if (clear && distance < 1.55 && soldier.cooldown <= 0) {
        soldier.cooldown = 1.05;
        soldier.kick = 1;
        attacks.push({ damage: 10, from: muzzleOf(soldier), kind: 'melee' });
      }

      if (soldier.flash > 0) {
        soldier.flash -= dt;
        soldier.muzzle.visible = true;
        soldier.muzzle.position.copy(muzzleOf(soldier));
        soldier.muzzle.scale.setScalar(0.7 + Math.random() * 0.6);
      } else {
        soldier.muzzle.visible = false;
      }
      if (soldier.hit > 0) soldier.hit = Math.max(0, soldier.hit - dt);
      paintHit(soldier, soldier.hit > 0 ? soldier.hit / 0.28 : 0);
    }
    let gunner = null;
    let gunnerDist = 12;
    for (const soldier of soldiers) {
      if (!soldier.alive || !soldier.clear || soldier.cooldown > 0) continue;
      if (soldier.distance < gunnerDist) {
        gunner = soldier;
        gunnerDist = soldier.distance;
      }
    }
    if (gunner && gunner.distance > 1.55) {
      gunner.cooldown = 1.7;
      gunner.kick = 1;
      gunner.flash = 0.12;
      const from = muzzleOf(gunner);
      gunner.muzzle.visible = true;
      gunner.muzzle.position.copy(from);
      attacks.push({ damage: 7, from, kind: 'gun' });
    }
    return attacks;
  }

  return { update, ray, hurt, soldiers };
}
