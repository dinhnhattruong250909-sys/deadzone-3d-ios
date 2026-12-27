import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function createAsphaltTexture() {
  const size = 1024;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');

  // Base weathered asphalt
  ctx.fillStyle = '#262a2e';
  ctx.fillRect(0, 0, size, size);

  // Asphalt aggregate speckle
  for (let i = 0; i < 24000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 26 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Sidewalk quadrants in corners
  ctx.fillStyle = '#393c3d';
  const pad = 270;
  ctx.fillRect(0, 0, pad, pad);
  ctx.fillRect(size - pad, 0, pad, pad);
  ctx.fillRect(0, size - pad, pad, pad);
  ctx.fillRect(size - pad, size - pad, pad, pad);

  // Sidewalk tile seams & curbs
  ctx.strokeStyle = '#202224';
  ctx.lineWidth = 3;
  const tile = 54;
  const drawGrid = (ox, oy, w, h) => {
    for (let x = ox; x <= ox + w; x += tile) {
      ctx.beginPath();
      ctx.moveTo(x, oy);
      ctx.lineTo(x, oy + h);
      ctx.stroke();
    }
    for (let y = oy; y <= oy + h; y += tile) {
      ctx.beginPath();
      ctx.moveTo(ox, y);
      ctx.lineTo(ox + w, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#5b5e5b';
    ctx.lineWidth = 8;
    ctx.strokeRect(ox, oy, w, h);
    ctx.strokeStyle = '#202224';
    ctx.lineWidth = 3;
  };
  drawGrid(0, 0, pad, pad);
  drawGrid(size - pad, 0, pad, pad);
  drawGrid(0, size - pad, pad, pad);
  drawGrid(size - pad, size - pad, pad, pad);

  // Faded yellow center lane lines
  ctx.fillStyle = 'rgba(205, 165, 62, 0.58)';
  for (let y = 12; y < pad - 24; y += 44) {
    ctx.fillRect(size / 2 - 4, y, 8, 24);
    ctx.fillRect(size / 2 - 4, size - y - 24, 8, 24);
  }
  for (let x = 12; x < pad - 24; x += 44) {
    ctx.fillRect(x, size / 2 - 4, 24, 8);
    ctx.fillRect(size - x - 24, size / 2 - 4, 24, 8);
  }

  // Faded crosswalk stripes around central intersection
  ctx.fillStyle = 'rgba(218, 214, 198, 0.38)';
  for (let i = -3; i <= 3; i++) {
    const off = size / 2 + i * 54 - 14;
    ctx.fillRect(off, pad - 2, 28, 52);
    ctx.fillRect(off, size - pad - 50, 28, 52);
    ctx.fillRect(pad - 2, off, 52, 28);
    ctx.fillRect(size - pad - 50, off, 52, 28);
  }

  // Center quarantine circle marking
  ctx.strokeStyle = 'rgba(210, 120, 42, 0.28)';
  ctx.lineWidth = 10;
  ctx.setLineDash([28, 18]);
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 130, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Oil stains, dirt patches, dark blood splatters
  for (let i = 0; i < 42; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 12 + Math.random() * 44;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    const isBlood = Math.random() < 0.28;
    grad.addColorStop(0, isBlood ? 'rgba(72, 16, 14, 0.55)' : 'rgba(12, 14, 15, 0.48)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Road cracks
  ctx.strokeStyle = 'rgba(10, 11, 13, 0.72)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 36; i++) {
    let x = Math.random() * size;
    let y = Math.random() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (Math.random() - 0.5) * 48;
      y += (Math.random() - 0.5) * 48;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createConcreteTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#4f5250';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 3200; i++) {
    const v = 58 + Math.floor(Math.random() * 38);
    ctx.fillStyle = `rgb(${v},${v + 1},${v - 2})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  // Hazard stripe band near bottom
  ctx.fillStyle = '#c88b26';
  ctx.fillRect(0, 204, 256, 30);
  ctx.fillStyle = '#1e2022';
  for (let x = -40; x < 300; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, 204);
    ctx.lineTo(x + 18, 204);
    ctx.lineTo(x + 2, 234);
    ctx.lineTo(x - 16, 234);
    ctx.closePath();
    ctx.fill();
  }

  // Grime streaks
  for (let i = 0; i < 16; i++) {
    const x = Math.random() * 256;
    ctx.fillStyle = 'rgba(18, 20, 19, 0.22)';
    ctx.fillRect(x, 0, 4 + Math.random() * 10, 80 + Math.random() * 160);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBuildingTexture() {
  const c = makeCanvas(256, 512);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#25292e';
  ctx.fillRect(0, 0, 256, 512);

  // Subtle concrete floors
  for (let y = 0; y < 512; y += 64) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, y, 256, 6);
  }

  // Windows (some broken dark, a few flickering amber/green emergency lights)
  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 4; col++) {
      const wx = 18 + col * 60;
      const wy = 24 + row * 64;
      const r = Math.random();
      if (r < 0.14) {
        ctx.fillStyle = '#d47c2d';
      } else if (r < 0.2) {
        ctx.fillStyle = '#387d57';
      } else {
        ctx.fillStyle = '#111519';
      }
      ctx.fillRect(wx, wy, 36, 40);
      ctx.strokeStyle = '#363b40';
      ctx.lineWidth = 2;
      ctx.strokeRect(wx, wy, 36, 40);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGlowSpriteTexture(innerColor = '#ffaa44', outerColor = 'rgba(255,90,20,0)') {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.28, innerColor);
  g.addColorStop(1, outerColor);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
