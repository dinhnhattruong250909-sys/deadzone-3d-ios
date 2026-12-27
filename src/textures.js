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

  // Rich weathered dark asphalt with wet sheen variation
  ctx.fillStyle = '#2b3036';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 28000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 32 + Math.floor(Math.random() * 36);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Wet rain-slicked dark puddles
  for (let i = 0; i < 18; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 34 + Math.random() * 68;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, 'rgba(18, 28, 38, 0.52)');
    g.addColorStop(0.65, 'rgba(24, 34, 44, 0.25)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sidewalk quadrants in corners
  ctx.fillStyle = '#43474a';
  const pad = 264;
  ctx.fillRect(0, 0, pad, pad);
  ctx.fillRect(size - pad, 0, pad, pad);
  ctx.fillRect(0, size - pad, pad, pad);
  ctx.fillRect(size - pad, size - pad, pad, pad);

  // Sidewalk tiles & concrete curbs
  const tile = 52;
  const drawGrid = (ox, oy, w, h) => {
    ctx.strokeStyle = '#25282b';
    ctx.lineWidth = 3;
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
    ctx.strokeStyle = '#6c706c';
    ctx.lineWidth = 10;
    ctx.strokeRect(ox, oy, w, h);
  };
  drawGrid(0, 0, pad, pad);
  drawGrid(size - pad, 0, pad, pad);
  drawGrid(0, size - pad, pad, pad);
  drawGrid(size - pad, size - pad, pad, pad);

  // Road double yellow center lines
  ctx.fillStyle = 'rgba(224, 178, 62, 0.68)';
  for (let y = 14; y < pad - 24; y += 46) {
    ctx.fillRect(size / 2 - 7, y, 5, 26);
    ctx.fillRect(size / 2 + 2, y, 5, 26);
    ctx.fillRect(size / 2 - 7, size - y - 26, 5, 26);
    ctx.fillRect(size / 2 + 2, size - y - 26, 5, 26);
  }
  for (let x = 14; x < pad - 24; x += 46) {
    ctx.fillRect(x, size / 2 - 7, 26, 5);
    ctx.fillRect(x, size / 2 + 2, 26, 5);
    ctx.fillRect(size - x - 26, size / 2 - 7, 26, 5);
    ctx.fillRect(size - x - 26, size / 2 + 2, 26, 5);
  }

  // Crosswalk stripes
  ctx.fillStyle = 'rgba(232, 228, 214, 0.45)';
  for (let i = -3; i <= 3; i++) {
    const off = size / 2 + i * 54 - 14;
    ctx.fillRect(off, pad - 2, 28, 54);
    ctx.fillRect(off, size - pad - 52, 28, 54);
    ctx.fillRect(pad - 2, off, 54, 28);
    ctx.fillRect(size - pad - 52, off, 54, 28);
  }

  // Center quarantine helipad / zone circle
  ctx.strokeStyle = 'rgba(235, 134, 46, 0.42)';
  ctx.lineWidth = 10;
  ctx.setLineDash([32, 18]);
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 132, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = 'rgba(235, 134, 46, 0.22)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 108, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle grime & blood stains
  for (let i = 0; i < 38; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 14 + Math.random() * 40;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    const isBlood = Math.random() < 0.3;
    grad.addColorStop(0, isBlood ? 'rgba(92, 20, 18, 0.5)' : 'rgba(14, 16, 18, 0.44)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cracks
  ctx.strokeStyle = 'rgba(12, 13, 15, 0.68)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 32; i++) {
    let x = Math.random() * size;
    let y = Math.random() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (Math.random() - 0.5) * 44;
      y += (Math.random() - 0.5) * 44;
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
  ctx.fillStyle = '#5a5e5c';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 3000; i++) {
    const v = 64 + Math.floor(Math.random() * 40);
    ctx.fillStyle = `rgb(${v},${v + 1},${v - 2})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  ctx.fillStyle = '#d9982b';
  ctx.fillRect(0, 202, 256, 32);
  ctx.fillStyle = '#1b1d20';
  for (let x = -40; x < 300; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, 202);
    ctx.lineTo(x + 18, 202);
    ctx.lineTo(x + 2, 234);
    ctx.lineTo(x - 16, 234);
    ctx.closePath();
    ctx.fill();
  }

  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = 'rgba(18, 20, 19, 0.22)';
    ctx.fillRect(Math.random() * 256, 0, 4 + Math.random() * 10, 90 + Math.random() * 150);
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
  ctx.fillStyle = '#292e35';
  ctx.fillRect(0, 0, 256, 512);

  for (let y = 0; y < 512; y += 64) {
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.fillRect(0, y, 256, 6);
  }

  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 4; col++) {
      const wx = 18 + col * 60;
      const wy = 24 + row * 64;
      const r = Math.random();
      if (r < 0.18) ctx.fillStyle = '#e58d35';
      else if (r < 0.25) ctx.fillStyle = '#3c9665';
      else if (r < 0.3) ctx.fillStyle = '#4776a3';
      else ctx.fillStyle = '#11151b';
      ctx.fillRect(wx, wy, 36, 40);
      ctx.strokeStyle = '#3b424a';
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
  const g = ctx.createRadialGradient(64, 64, 3, 64, 64, 62);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.24, innerColor);
  g.addColorStop(0.62, outerColor.replace('0)', '0.28)'));
  g.addColorStop(1, outerColor);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createShadowBlobTexture() {
  const c = makeCanvas(64, 64);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(0,0,0,0.68)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.34)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

export function createSmokeTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  g.addColorStop(0, 'rgba(210, 214, 220, 0.72)');
  g.addColorStop(0.45, 'rgba(130, 136, 144, 0.36)');
  g.addColorStop(1, 'rgba(40, 44, 48, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRingTexture(colorHex = '#ff8833') {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  const g = ctx.createRadialGradient(128, 128, 72, 128, 128, 124);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.65, colorHex);
  g.addColorStop(0.84, '#ffffff');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMuzzleStarTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.translate(64, 64);
  const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 56);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.25, '#ffe082');
  g.addColorStop(0.6, 'rgba(255, 132, 32, 0.55)');
  g.addColorStop(1, 'rgba(255, 80, 10, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 56, 0, Math.PI * 2);
  ctx.fill();

  // 4-point star flares
  ctx.fillStyle = 'rgba(255, 245, 200, 0.9)';
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.ellipse(0, 0, 56, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
