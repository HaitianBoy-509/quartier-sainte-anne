import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { resolveCircle, sampleHeight } from './collision.js';

const TARGET_HEIGHT = 1.7;
const RADIUS = 0.38;

const PEOPLE = [
  { file: 'Kaya.glb', speed: 1.15 },
  { file: 'Big_Vegas.glb', speed: 1.28 },
  { file: 'Lola.glb', speed: 1.05 },
  { file: 'Arissa.glb', speed: 1.22 },
  { file: 'Ely.glb', speed: 1.1 },
  { file: 'Aiden.glb', speed: 1.35 },
];

const ROUTES = [
  [[-22, 4.55], [22, 4.55]],
  [[20, -4.55], [-20, -4.55]],
  [[-16, 5.5], [-16, -12]],
  [[-12, -16.2], [18, -16.2]],
  [[6, 4.55], [24, 4.55]],
  [[-14.6, -2], [-14.6, -20]],
];

function inPlace(clip) {
  const tracks = clip.tracks.map((track) => {
    if (!track.name.endsWith('.position') || !track.name.includes('Hips')) return track;
    const values = track.values.slice();
    const steps = track.times.length;
    const x0 = values[0];
    const z0 = values[2];
    const x1 = values[(steps - 1) * 3];
    const z1 = values[(steps - 1) * 3 + 2];
    for (let i = 0; i < steps; i += 1) {
      const t = steps === 1 ? 0 : i / (steps - 1);
      values[i * 3] -= x0 + (x1 - x0) * t;
      values[i * 3 + 2] -= z0 + (z1 - z0) * t;
    }
    return new THREE.VectorKeyframeTrack(track.name, track.times.slice(), values);
  });
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

function adaptClip(clip, rests) {
  const tracks = [];
  for (const track of clip.tracks) {
    if (track.name.endsWith('.position')) continue;
    if (!track.name.endsWith('.quaternion')) {
      tracks.push(track);
      continue;
    }
    const bone = track.name.slice(0, -'.quaternion'.length);
    const rest = rests.get(bone);
    if (!rest) {
      tracks.push(track.clone());
      continue;
    }
    const values = track.values.slice();
    const pose = new THREE.Quaternion();
    const out = new THREE.Quaternion();
    for (let i = 0; i < values.length; i += 4) {
      pose.fromArray(values, i);
      out.copy(rest).multiply(pose);
      out.toArray(values, i);
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(track.name, track.times.slice(), values));
  }
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

function posture(model) {
  let head = null;
  let hips = null;
  model.traverse((node) => {
    const name = node.name.replace(':', '');
    if (name === 'mixamorigHead') head = node;
    if (name === 'mixamorigHips') hips = node;
  });
  if (!head || !hips) return 0;
  const above = new THREE.Vector3();
  const below = new THREE.Vector3();
  head.getWorldPosition(above);
  hips.getWorldPosition(below);
  return above.y - below.y;
}

function plainClip(clip) {
  const tracks = clip.tracks
    .filter((track) => !track.name.endsWith('.position'))
    .map((track) => track.clone());
  return new THREE.AnimationClip(`${clip.name}-plain`, clip.duration, tracks);
}

function ground(model) {
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  model.position.y -= bounds.min.y;
}

function fit(model) {
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const height = bounds.max.y - bounds.min.y;
  if (height > 0.01) model.scale.multiplyScalar(TARGET_HEIGHT / height);
  model.updateMatrixWorld(true);
  const grounded = new THREE.Box3().setFromObject(model);
  model.position.y -= grounded.min.y;
}

function loopRoute(points) {
  const route = points.map(([x, z]) => new THREE.Vector3(x, 0, z));
  if (route.length === 2) route.push(route[0].clone(), route[1].clone());
  return route;
}

export async function createCrowd(scene, colliders, surfaces) {
  const loader = new GLTFLoader();
  const idleGltf = await loader.loadAsync('/characters/anims/Idle.glb');
  const walkGltf = await loader.loadAsync('/characters/anims/Walk.glb');
  const idleClip = inPlace(idleGltf.animations[0]);
  const walkClip = inPlace(walkGltf.animations[0]);
  const people = [];

  for (let index = 0; index < PEOPLE.length; index += 1) {
    const entry = PEOPLE[index];
    try {
      const gltf = await loader.loadAsync(`/characters/crowd/${entry.file}`);
      const model = gltf.scene;
      model.traverse((node) => {
        if (!node.isMesh && !node.isSkinnedMesh) return;
        node.castShadow = true;
        node.receiveShadow = true;
        node.frustumCulled = false;
      });
      fit(model);
      const rests = new Map();
      let rigged = false;
      model.traverse((node) => {
        if (node.name.replace(':', '') !== 'mixamorigHips') return;
        rigged = true;
        rests.set(node.name, node.quaternion.clone());
      });
      if (!rigged) {
        console.warn(`Passant sans squelette Mixamo: ${entry.file}`);
        continue;
      }
      function preview(useRest) {
        const mixer = new THREE.AnimationMixer(model);
        const idleClipFor = useRest ? adaptClip(idleClip, rests) : plainClip(idleClip);
        const walkClipFor = useRest ? adaptClip(walkClip, rests) : plainClip(walkClip);
        const idle = mixer.clipAction(idleClipFor);
        const walk = mixer.clipAction(walkClipFor);
        idle.play();
        mixer.update(0.05);
        return { mixer, idle, walk, score: posture(model) };
      }
      const corrected = preview(true);
      const plain = preview(false);
      const pose = plain.score > corrected.score ? plain : corrected;
      pose.mixer.update(0.05);
      ground(model);
      if (pose.score < 0.35) {
        console.warn(`Passant mal orienté: ${entry.file}`);
        continue;
      }
      const { mixer, idle, walk } = pose;
      idle.play();
      const route = loopRoute(ROUTES[index]);
      const group = new THREE.Group();
      group.add(model);
      group.position.copy(route[0]);
      scene.add(group);
      people.push({
        group,
        mixer,
        idle,
        walk,
        current: idle,
        route,
        cursor: 1,
        speed: entry.speed,
        pause: index * 0.7,
        stuck: 0,
        best: Infinity,
      });
    } catch (error) {
      console.warn(`Passant ignoré: ${entry.file}`, error);
    }
  }

  const position = new THREE.Vector3();
  const heading = new THREE.Vector3();

  function play(person, action) {
    if (person.current === action) return;
    action.reset().fadeIn(0.2).play();
    person.current.fadeOut(0.2);
    person.current = action;
  }

  function update(dt, player) {
    for (const person of people) {
      const target = person.route[person.cursor];
      position.copy(person.group.position);
      if (person.pause > 0) {
        person.pause -= dt;
        play(person, person.idle);
      } else {
        heading.set(target.x - position.x, 0, target.z - position.z);
        const distance = heading.length();
        if (distance + 0.08 < person.best) {
          person.best = distance;
          person.stuck = 0;
        } else {
          person.stuck += dt;
        }
        if (distance < 0.45 || person.stuck > 1.6) {
          person.cursor = (person.cursor + 1) % person.route.length;
          person.best = Infinity;
          person.stuck = 0;
          if (person.cursor % 2 === 0) person.pause = 0.6 + Math.random() * 1.4;
        } else {
          heading.multiplyScalar(1 / distance);
          if (player) {
            const awayX = position.x - player.x;
            const awayZ = position.z - player.z;
            if (awayX * awayX + awayZ * awayZ < 1.3) {
              heading.x += awayX;
              heading.z += awayZ;
              heading.normalize();
            }
          }
          position.x += heading.x * person.speed * dt;
          position.z += heading.z * person.speed * dt;
          play(person, person.walk);
          const face = Math.atan2(heading.x, heading.z);
          let delta = face - person.group.rotation.y;
          while (delta > Math.PI) delta -= Math.PI * 2;
          while (delta < -Math.PI) delta += Math.PI * 2;
          person.group.rotation.y += delta * Math.min(1, dt * 8);
        }
      }
      resolveCircle(position, RADIUS, colliders);
      position.y = sampleHeight(position.x, position.z, surfaces);
      person.group.position.copy(position);
      person.mixer.update(dt);
    }
  }

  return { update };
}
