import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { armBones, poseAim, poseCarry, releaseScale } from './hold.js';
import { asset } from './asset.js';

const ROSTER = [
  { name: 'Claire', url: asset('characters/Claire.glb'), yaw: 0 },
  { name: 'AJ', url: asset('characters/AJ.glb'), yaw: 0 },
  { name: 'Mamie', url: asset('characters/Granny.glb'), yaw: 0 },
];

const TARGET_HEIGHT = 1.74;

function clipByName(animations, names) {
  const wanted = names.map((name) => name.toLowerCase());
  return animations.find((clip) => wanted.includes(clip.name.toLowerCase())) || null;
}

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

function clipSpeed(clip) {
  const hips = clip.tracks.find((track) => track.name.includes('Hips') && track.name.endsWith('.position'));
  if (!hips || clip.duration <= 0) return 0;
  const last = (hips.times.length - 1) * 3;
  const distance = Math.hypot(hips.values[last] - hips.values[0], hips.values[last + 2] - hips.values[2]);
  return distance / clip.duration;
}

function fitToGround(model) {
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const height = bounds.max.y - bounds.min.y;
  if (height > 0.01) model.scale.multiplyScalar(TARGET_HEIGHT / height);
  model.updateMatrixWorld(true);
  const grounded = new THREE.Box3().setFromObject(model);
  model.position.y -= grounded.min.y;
}

function prepareModel(gltf, yaw, clips, speeds) {
  const model = gltf.scene;
  model.traverse((object) => {
    if (!object.isMesh && !object.isSkinnedMesh) return;
    object.castShadow = true;
    object.receiveShadow = true;
    object.frustumCulled = false;
  });
  model.rotation.y = yaw;
  fitToGround(model);

  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const key of ['idle', 'walk', 'run']) {
    const clip = clips[key];
    if (!clip) continue;
    const action = mixer.clipAction(clip);
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.enabled = true;
    action.clampWhenFinished = false;
    actions[key] = action;
  }

  return { model, mixer, actions, speeds, current: null };
}

async function loadSharedClips(loader) {
  const files = [
    ['idle', asset('characters/anims/Idle.glb')],
    ['walk', asset('characters/anims/Walk.glb')],
    ['run', asset('characters/anims/Run_Forward.glb')],
  ];
  const clips = {};
  const speeds = { idle: 0, walk: 0, run: 0 };
  for (const [key, url] of files) {
    const gltf = await loader.loadAsync(url);
    const source = gltf.animations[0];
    speeds[key] = clipSpeed(source);
    clips[key] = inPlace(source);
  }
  return { clips, speeds };
}

export async function createCharacter(onProgress) {
  const loader = new GLTFLoader();
  const root = new THREE.Group();
  if (onProgress) onProgress(88, 'Chargement des animations');
  const shared = await loadSharedClips(loader);
  const figures = [];

  for (let index = 0; index < ROSTER.length; index += 1) {
    const entry = ROSTER[index];
    if (onProgress) onProgress(90 + index, `Chargement de ${entry.name}`);
    const gltf = await loader.loadAsync(entry.url);
    const own = {
      idle: clipByName(gltf.animations, ['idle']),
      walk: clipByName(gltf.animations, ['walk']),
      run: clipByName(gltf.animations, ['run']),
    };
    const useOwn = own.idle && own.walk && own.run;
    const clips = useOwn ? own : shared.clips;
    const speeds = useOwn ? { idle: 0, walk: 1.55, run: 4.2 } : shared.speeds;
    const figure = prepareModel(gltf, entry.yaw, clips, speeds);
    figure.name = entry.name;
    figure.bones = armBones(figure.model);
    figure.model.visible = index === 0;
    root.add(figure.model);
    figures.push(figure);
  }

  let active = 0;
  let carried = null;
  let aiming = false;

  function handOf(figure) {
    let hand = null;
    figure.model.traverse((node) => {
      if (node.name === 'mixamorigRightHand') hand = node;
    });
    return hand;
  }

  function grip(object) {
    carried = object;
    if (!poseCarry(figures[active], object, root)) {
      const hand = handOf(figures[active]);
      (hand || figures[active].model).add(object);
      object.position.set(0, 0.1, 0.05);
      object.rotation.set(0, Math.PI / 2, 0);
    }
  }

  function play(figure, key) {
    const next = figure.actions[key] || figure.actions.idle;
    if (!next || figure.current === next) return;
    next.reset().fadeIn(0.18).play();
    if (figure.current) figure.current.fadeOut(0.18);
    figure.current = next;
  }

  function use(index) {
    const next = ((index % figures.length) + figures.length) % figures.length;
    if (next === active) return figures[active].name;
    figures[active].model.visible = false;
    if (figures[active].current) figures[active].current.fadeOut(0.1);
    figures[active].current = null;
    const weapon = carried;
    if (weapon && weapon.parent) weapon.parent.remove(weapon);
    carried = null;
    active = next;
    figures[active].model.visible = true;
    if (weapon) grip(weapon);
    play(figures[active], 'idle');
    figures[active].mixer.update(0);
    return figures[active].name;
  }

  function update(dt, speed, running) {
    const figure = figures[active];
    const key = speed < 0.2 ? 'idle' : running ? 'run' : 'walk';
    play(figure, key);
    const action = figure.actions[key];
    const authored = figure.speeds[key] || 0;
    if (action && authored > 0.4 && speed > 0.25) {
      action.timeScale = THREE.MathUtils.clamp(speed / authored, 0.82, 1.2);
    } else if (action) {
      action.timeScale = 1;
    }
    figure.mixer.update(dt);
    if (carried) {
      if (aiming) poseAim(figure, carried, root);
      else poseCarry(figure, carried, root);
    }
  }

  function setAiming(value) {
    aiming = value;
  }

  function hold(object) {
    if (carried && carried !== object && carried.parent) carried.parent.remove(carried);
    grip(object);
  }

  function release() {
    if (!carried) return null;
    const object = carried;
    carried = null;
    releaseScale(object);
    if (object.parent) object.parent.remove(object);
    return object;
  }

  function face(angle) {
    root.rotation.y = angle;
  }

  function facingYaw() {
    let hips = null;
    figures[active].model.traverse((node) => {
      if (node.name.replace(/:/g, '') === 'mixamorigHips') hips = node;
    });
    if (!hips) return root.rotation.y;
    hips.updateWorldMatrix(true, false);
    const forward = new THREE.Vector3(1, 0, 0).applyQuaternion(hips.getWorldQuaternion(new THREE.Quaternion()));
    forward.y = 0;
    if (forward.lengthSq() < 1e-6) return root.rotation.y;
    return Math.atan2(forward.x, forward.z);
  }

  function setFacing(angle, dt) {
    let delta = angle - root.rotation.y;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    root.rotation.y += delta * Math.min(1, dt * 10);
  }

  if (figures[0]) {
    play(figures[0], 'idle');
    figures[0].mixer.update(0.4);
  }

  return {
    group: root,
    update,
    setFacing,
    face,
    hold,
    release,
    setAiming,
    get carrying() {
      return carried;
    },
    use,
    get name() {
      return figures[active].name;
    },
    facingYaw,
    get count() {
      return figures.length;
    },
    get names() {
      return figures.map((figure) => figure.name);
    },
  };
}
