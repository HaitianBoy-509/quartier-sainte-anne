import * as THREE from 'three';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTexture(width, height, draw, colorSpace = THREE.SRGBColorSpace) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = colorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function shade(hex, amount) {
  const { r, g, b } = hexToRgb(hex);
  const f = (c) => Math.max(0, Math.min(255, Math.round(c + amount)));
  return `rgb(${f(r)}, ${f(g)}, ${f(b)})`;
}

export function createTextures() {
  const wallCache = new Map();

  function wallTexture(hex) {
    if (wallCache.has(hex)) return wallCache.get(hex);
    const rand = mulberry32(hex.split('').reduce((s, c) => s + c.charCodeAt(0), 0) + 17);
    const texture = canvasTexture(512, 512, (g, w, h) => {
      g.fillStyle = hex;
      g.fillRect(0, 0, w, h);

      const image = g.getImageData(0, 0, w, h);
      const data = image.data;
      for (let i = 0; i < data.length; i += 4) {
        const n = (rand() - 0.5) * 28;
        data[i] += n;
        data[i + 1] += n;
        data[i + 2] += n * 0.85;
      }
      g.putImageData(image, 0, 0);

      g.globalAlpha = 0.18;
      for (let i = 0; i < 18; i++) {
        g.strokeStyle = rand() > 0.5 ? 'rgba(40,30,20,0.45)' : 'rgba(255,255,255,0.2)';
        g.lineWidth = 1 + rand() * 2;
        g.beginPath();
        const x = rand() * w;
        g.moveTo(x, rand() * h);
        g.bezierCurveTo(x + rand() * 30, h * 0.3, x - rand() * 20, h * 0.6, x + (rand() - 0.5) * 40, h);
        g.stroke();
      }
      g.globalAlpha = 1;

      const dirt = g.createLinearGradient(0, h * 0.72, 0, h);
      dirt.addColorStop(0, 'rgba(60, 42, 28, 0)');
      dirt.addColorStop(1, 'rgba(60, 42, 28, 0.38)');
      g.fillStyle = dirt;
      g.fillRect(0, 0, w, h);

      const sky = g.createLinearGradient(0, 0, 0, h * 0.18);
      sky.addColorStop(0, 'rgba(255,255,255,0.13)');
      sky.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = sky;
      g.fillRect(0, 0, w, h);

      g.globalAlpha = 0.25;
      g.strokeStyle = shade(hex, -35);
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(0, h * 0.33);
      g.lineTo(w, h * 0.33);
      g.stroke();
      g.globalAlpha = 1;
    });
    wallCache.set(hex, texture);
    return texture;
  }

  const asphalt = canvasTexture(512, 512, (g, w, h) => {
    const rand = mulberry32(42);
    g.fillStyle = '#3e4246';
    g.fillRect(0, 0, w, h);
    const image = g.getImageData(0, 0, w, h);
    const data = image.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const n = (rand() - 0.5) * 36;
        const grit = rand() > 0.82 ? 30 : 0;
        data[i] += n + grit;
        data[i + 1] += n + grit * 0.9;
        data[i + 2] += n + grit * 0.8;
      }
    }
    g.putImageData(image, 0, 0);
    g.globalAlpha = 0.35;
    for (let i = 0; i < 7; i++) {
      g.fillStyle = rand() > 0.5 ? '#2c2f33' : '#5a564e';
      g.beginPath();
      g.ellipse(rand() * w, rand() * h, 30 + rand() * 70, 12 + rand() * 24, rand() * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 0.55;
    g.strokeStyle = '#2a2d31';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, 80);
    g.lineTo(220, 140);
    g.lineTo(400, 110);
    g.lineTo(512, 160);
    g.stroke();
    g.globalAlpha = 1;
  });

  const concrete = canvasTexture(512, 512, (g, w, h) => {
    const rand = mulberry32(77);
    g.fillStyle = '#c9c3b6';
    g.fillRect(0, 0, w, h);
    const image = g.getImageData(0, 0, w, h);
    const data = image.data;
    for (let i = 0; i < data.length; i += 4) {
      const n = (rand() - 0.5) * 22;
      data[i] += n;
      data[i + 1] += n;
      data[i + 2] += n * 0.9;
    }
    g.putImageData(image, 0, 0);
    g.strokeStyle = 'rgba(90, 84, 74, 0.45)';
    g.lineWidth = 2;
    for (let y = 64; y < h; y += 96) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y + (rand() - 0.5) * 6);
      g.stroke();
    }
    g.globalAlpha = 0.22;
    g.fillStyle = '#6e6558';
    for (let i = 0; i < 10; i++) {
      g.fillRect(rand() * w, rand() * h, 20 + rand() * 50, 8 + rand() * 16);
    }
    g.globalAlpha = 1;
  });

  const dirt = canvasTexture(512, 512, (g, w, h) => {
    const rand = mulberry32(91);
    g.fillStyle = '#8d734c';
    g.fillRect(0, 0, w, h);
    const image = g.getImageData(0, 0, w, h);
    const data = image.data;
    for (let i = 0; i < data.length; i += 4) {
      const n = (rand() - 0.5) * 34;
      data[i] += n;
      data[i + 1] += n * 0.85;
      data[i + 2] += n * 0.55;
    }
    g.putImageData(image, 0, 0);
    g.globalAlpha = 0.28;
    for (let i = 0; i < 40; i++) {
      g.fillStyle = rand() > 0.7 ? '#d7c7a2' : '#5e4932';
      g.fillRect(rand() * w, rand() * h, 2 + rand() * 4, 2 + rand() * 3);
    }
    g.globalAlpha = 1;
  });

  const corrugation = canvasTexture(256, 32, (g, w, h) => {
    const image = g.createImageData(w, h);
    const data = image.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = Math.cos((x / w) * Math.PI * 2 * 18);
        const nx = -dx * 0.85;
        const nz = 1;
        const len = Math.hypot(nx, nz);
        const i = (y * w + x) * 4;
        data[i] = (nx / len * 0.5 + 0.5) * 255;
        data[i + 1] = 127;
        data[i + 2] = (nz / len * 0.5 + 0.5) * 255;
        data[i + 3] = 255;
      }
    }
    g.putImageData(image, 0, 0);
  }, THREE.NoColorSpace);

  const leaf = canvasTexture(256, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#2f6a32';
    g.beginPath();
    g.ellipse(w * 0.55, h * 0.5, w * 0.42, h * 0.28, -0.2, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#1d4a22';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(w * 0.12, h * 0.62);
    g.quadraticCurveTo(w * 0.4, h * 0.48, w * 0.9, h * 0.4);
    g.stroke();
  });

  function signTexture(text, background, foreground) {
    return canvasTexture(640, 200, (g, w, h) => {
      g.fillStyle = background;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = foreground;
      g.lineWidth = 10;
      g.strokeRect(12, 12, w - 24, h - 24);
      g.fillStyle = foreground;
      g.font = '700 78px "Segoe UI", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, w / 2, h / 2 + 4);
    });
  }

  function awningTexture(a, b) {
    return canvasTexture(256, 64, (g, w, h) => {
      const stripes = 8;
      for (let i = 0; i < stripes; i++) {
        g.fillStyle = i % 2 === 0 ? a : b;
        g.fillRect((w / stripes) * i, 0, w / stripes + 1, h);
      }
    });
  }

  function fabric(hex) {
    const rand = mulberry32(hex.length * 13 + 3);
    return canvasTexture(128, 128, (g, w, h) => {
      g.fillStyle = hex;
      g.fillRect(0, 0, w, h);
      const image = g.getImageData(0, 0, w, h);
      for (let i = 0; i < image.data.length; i += 4) {
        const n = (rand() - 0.5) * 18;
        image.data[i] += n;
        image.data[i + 1] += n;
        image.data[i + 2] += n;
      }
      g.putImageData(image, 0, 0);
    });
  }

  const skin = canvasTexture(128, 128, (g, w, h) => {
    const rand = mulberry32(5);
    g.fillStyle = '#6b4030';
    g.fillRect(0, 0, w, h);
    const image = g.getImageData(0, 0, w, h);
    for (let i = 0; i < image.data.length; i += 4) {
      const n = (rand() - 0.5) * 16;
      image.data[i] += n + 6;
      image.data[i + 1] += n;
      image.data[i + 2] += n * 0.7;
    }
    g.putImageData(image, 0, 0);
  });

  return { wallTexture, asphalt, concrete, dirt, corrugation, leaf, signTexture, awningTexture, fabric, skin };
}
