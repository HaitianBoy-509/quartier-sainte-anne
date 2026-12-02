import * as THREE from 'three';
import { nearestHit } from './collision.js';

const MIN_PITCH = -0.78;
const MAX_PITCH = 1.05;
const DISTANCE = 4.35;
const LOOK_HEIGHT = 1.42;
const MIN_DISTANCE = 0.55;

export function createCameraRig(camera) {
  const yaw = -Math.PI / 2;
  const state = {
    yaw,
    pitch: -0.28,
    ready: false,
  };
  const hinge = new THREE.Vector3();
  const lookDirection = new THREE.Vector3();
  const ideal = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const quaternion = new THREE.Quaternion();
  let kick = 0;
  let shake = 0;

  function forward(target) {
    euler.set(state.pitch, state.yaw, 0, 'YXZ');
    quaternion.setFromEuler(euler);
    target.set(0, 0, -1).applyQuaternion(quaternion);
    return target;
  }

  return {
    get yaw() {
      return state.yaw;
    },
    addLook(dx, dy) {
      state.yaw -= dx * 0.00215;
      state.pitch = THREE.MathUtils.clamp(state.pitch - dy * 0.0018, MIN_PITCH, MAX_PITCH);
    },
    punch(amount) {
      kick = Math.min(0.07, kick + amount);
      shake = Math.min(0.18, shake + amount * 1.6);
    },
    horizontalForward(target) {
      forward(target);
      target.y = 0;
      if (target.lengthSq() < 1e-6) target.set(0, 0, -1);
      return target.normalize();
    },
    update(dt, playerPosition, colliders, desiredDistance = DISTANCE, shoulder = 0) {
      forward(lookDirection);
      const flat = lookDirection.clone();
      flat.y = 0;
      if (flat.lengthSq() < 1e-6) flat.set(0, 0, -1);
      flat.normalize();
      const side = shoulder;
      hinge.set(
        playerPosition.x - flat.z * side,
        playerPosition.y + (side ? 1.38 : LOOK_HEIGHT),
        playerPosition.z + flat.x * side,
      );
      const back = lookDirection.clone().multiplyScalar(-1).normalize();
      const hit = nearestHit(hinge, back, colliders, desiredDistance);
      const distance = hit === null ? desiredDistance : Math.max(MIN_DISTANCE, hit - 0.28);
      ideal.copy(hinge).addScaledVector(back, distance);
      const floor = Math.max(0.5, playerPosition.y + 0.45);
      if (ideal.y < floor) ideal.y = floor;

      if (!state.ready) {
        camera.position.copy(ideal);
        state.ready = true;
      } else {
        const rate = hit === null ? 11 : 24;
        camera.position.lerp(ideal, 1 - Math.exp(-rate * dt));
      }
      if (camera.position.y < floor) camera.position.y = floor;

      kick *= Math.exp(-dt * 8);
      shake *= Math.exp(-dt * 14);
      if (shake > 0.002) {
        camera.position.x += (Math.random() - 0.5) * shake;
        camera.position.z += (Math.random() - 0.5) * shake;
      }

      euler.set(Math.min(MAX_PITCH, state.pitch + kick), state.yaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(euler);
    },
  };
}
