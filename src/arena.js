import * as THREE from 'three';
import {
  createAsphaltTexture,
  createConcreteTexture,
  createBuildingTexture,
  createGlowSpriteTexture,
} from './textures.js';

export const ARENA_HALF = 31;

export function buildArena(scene) {
  const colliders = []; // { minX, maxX, minZ, maxZ, blockBullets }
  const fires = []; // animated burning barrels
  const hazardLights = [];

  const asphaltTex = createAsphaltTexture();
  const concreteTex = createConcreteTexture();
  const buildingTex = createBuildingTexture();
  const fireGlowTex = createGlowSpriteTexture('#ff9c38', 'rgba(255,60,10,0)');
  const lampGlowTex = createGlowSpriteTexture('#ffe1a8', 'rgba(255,190,90,0)');

  // Playable ground
  const groundGeo = new THREE.PlaneGeometry(ARENA_HALF * 2 + 4, ARENA_HALF * 2 + 4);
  const groundMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: 0.92,
    metalness: 0.06,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Outer dark apron so edges never show void
  const outerGeo = new THREE.PlaneGeometry(240, 240);
  const outerMat = new THREE.MeshStandardMaterial({ color: 0x121519, roughness: 1 });
  const outerGround = new THREE.Mesh(outerGeo, outerMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.06;
  scene.add(outerGround);

  // Perimeter barricade walls
  const wallMat = new THREE.MeshStandardMaterial({
    map: concreteTex,
    roughness: 0.85,
    metalness: 0.1,
  });
  const wallLen = ARENA_HALF * 2 + 2;
  const wallConfigs = [
    { x: 0, z: -ARENA_HALF - 0.8, w: wallLen, d: 1.6 },
    { x: 0, z: ARENA_HALF + 0.8, w: wallLen, d: 1.6 },
    { x: -ARENA_HALF - 0.8, z: 0, w: 1.6, d: wallLen },
    { x: ARENA_HALF + 0.8, z: 0, w: 1.6, d: wallLen },
  ];
  for (const wc of wallConfigs) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(wc.w, 2.6, wc.d), wallMat);
    m.position.set(wc.x, 1.3, wc.z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
  }

  // Ruined surrounding skyline buildings
  const bldgMat = new THREE.MeshStandardMaterial({
    map: buildingTex,
    roughness: 0.9,
    metalness: 0.08,
  });
  const darkRoofMat = new THREE.MeshStandardMaterial({ color: 0x1b1f24, roughness: 0.95 });
  const skylinePositions = [
    [-46, -42, 16, 26, 14],
    [-22, -46, 18, 20, 14],
    [4, -48, 20, 32, 16],
    [28, -46, 16, 22, 14],
    [48, -40, 16, 28, 16],
    [-48, -14, 14, 24, 18],
    [-48, 14, 15, 29, 18],
    [48, -12, 14, 21, 18],
    [48, 16, 16, 27, 18],
    [-44, 44, 18, 22, 16],
    [-18, 48, 18, 18, 14],
    [16, 48, 20, 24, 14],
    [44, 44, 18, 25, 16],
  ];
  for (const [bx, bz, bw, bh, bd] of skylinePositions) {
    const b = new THREE.Mesh(
      new THREE.BoxGeometry(bw, bh, bd),
      [bldgMat, bldgMat, darkRoofMat, darkRoofMat, bldgMat, bldgMat]
    );
    b.position.set(bx, bh / 2, bz);
    scene.add(b);
  }

  // Helper to add a wrecked car obstacle
  const addWreckedCar = (x, z, rotY, bodyColor, hasHazard = false) => {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotY;

    const bodyMat = new THREE.MeshStandardMaterial({
      color: bodyColor,
      roughness: 0.72,
      metalness: 0.35,
    });
    const rustMat = new THREE.MeshStandardMaterial({ color: 0x3b2c25, roughness: 0.9 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x182329,
      roughness: 0.35,
      metalness: 0.6,
    });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x141618, roughness: 0.95 });

    // Lower chassis
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 4.6), bodyMat);
    chassis.position.y = 0.75;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    group.add(chassis);

    // Cabin
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.72, 2.3), glassMat);
    cabin.position.set(0, 1.48, -0.15);
    cabin.castShadow = true;
    group.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.14, 2.1), rustMat);
    roof.position.set(0, 1.88, -0.15);
    group.add(roof);

    // 4 wheels
    const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelCoords = [
      [-1.06, 0.42, 1.4],
      [1.06, 0.42, 1.4],
      [-1.06, 0.42, -1.4],
      [1.06, 0.42, -1.4],
    ];
    for (const [wx, wy, wz] of wheelCoords) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, wy, wz);
      group.add(w);
    }

    // Flickering hazard lights on select wrecks
    if (hasHazard) {
      const bulbMat = new THREE.MeshBasicMaterial({ color: 0xff8c24 });
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.12), bulbMat);
      b1.position.set(-0.72, 0.85, 2.32);
      const b2 = b1.clone();
      b2.position.x = 0.72;
      group.add(b1, b2);
      hazardLights.push({ mats: [bulbMat], phase: Math.random() * 6 });
    }

    scene.add(group);

    // Compute world AABB approx from rotation
    const cos = Math.abs(Math.cos(rotY));
    const sin = Math.abs(Math.sin(rotY));
    const halfW = 1.25 * cos + 2.45 * sin;
    const halfD = 1.25 * sin + 2.45 * cos;
    colliders.push({
      minX: x - halfW,
      maxX: x + halfW,
      minZ: z - halfD,
      maxZ: z + halfD,
      blockBullets: true,
    });
  };

  // Place 4 tactical vehicle wrecks in quadrants (generous clearance around center)
  addWreckedCar(-13, -12, 0.42, 0x4b5648, true);
  addWreckedCar(14, -11, -0.55, 0x5c4338, false);
  addWreckedCar(-14, 13, 1.28, 0x3b4852, false);
  addWreckedCar(13, 14, -1.12, 0x585240, true);

  // Concrete tactical Jersey barriers
  const addBarrier = (x, z, rotY) => {
    const bw = 4.6;
    const bd = 1.05;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(bw, 1.25, bd), wallMat);
    mesh.position.set(x, 0.625, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    const cos = Math.abs(Math.cos(rotY));
    const sin = Math.abs(Math.sin(rotY));
    const halfW = (bw / 2) * cos + (bd / 2) * sin;
    const halfD = (bw / 2) * sin + (bd / 2) * cos;
    colliders.push({
      minX: x - halfW,
      maxX: x + halfW,
      minZ: z - halfD,
      maxZ: z + halfD,
      blockBullets: false, // low cover: players & bullets shoot over barriers!
    });
  };

  addBarrier(0, -16.5, 0);
  addBarrier(0, 16.5, 0);
  addBarrier(-17.5, 0, Math.PI / 2);
  addBarrier(17.5, 0, Math.PI / 2);

  // Burning oil barrels (atmosphere + landmarks)
  const barrelMat = new THREE.MeshStandardMaterial({
    color: 0x4c352a,
    roughness: 0.78,
    metalness: 0.4,
  });
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: 0xff5a18,
    transparent: true,
    opacity: 0.85,
  });
  const flameInnerMat = new THREE.MeshBasicMaterial({
    color: 0xffd25a,
    transparent: true,
    opacity: 0.95,
  });

  const barrelCoords = [
    [-8.5, -8.5],
    [8.5, -8.5],
    [-8.5, 8.5],
    [8.5, 8.5],
  ];

  for (const [fx, fz] of barrelCoords) {
    const g = new THREE.Group();
    g.position.set(fx, 0, fz);

    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 1.2, 10), barrelMat);
    drum.position.y = 0.6;
    drum.castShadow = true;
    g.add(drum);

    const flameOuter = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.15, 7), flameOuterMat);
    flameOuter.position.y = 1.62;
    g.add(flameOuter);

    const flameInner = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.75, 6), flameInnerMat);
    flameInner.position.y = 1.48;
    g.add(flameInner);

    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: fireGlowTex,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        opacity: 0.85,
      })
    );
    glow.position.y = 1.75;
    glow.scale.set(2.8, 2.8, 1);
    g.add(glow);

    const light = new THREE.PointLight(0xff7728, 11, 15, 1.8);
    light.position.y = 2.1;
    g.add(light);

    scene.add(g);
    fires.push({
      flameOuter,
      flameInner,
      glow,
      light,
      seed: Math.random() * 20,
    });

    colliders.push({
      minX: fx - 0.65,
      maxX: fx + 0.65,
      minZ: fz - 0.65,
      maxZ: fz + 0.65,
      blockBullets: false,
    });
  }

  // Streetlamps around corners
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x30363b, metalness: 0.6, roughness: 0.5 });
  const lampCoords = [
    [-22, -22, 0.78],
    [22, -22, -0.78],
    [-22, 22, 2.35],
    [22, 22, -2.35],
  ];
  for (const [lx, lz, rot] of lampCoords) {
    const lg = new THREE.Group();
    lg.position.set(lx, 0, lz);
    lg.rotation.y = rot;

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 6.2, 8), poleMat);
    pole.position.y = 3.1;
    lg.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 2.0), poleMat);
    arm.position.set(0, 6.1, 0.9);
    lg.add(arm);

    const lampGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: lampGlowTex,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        opacity: 0.75,
      })
    );
    lampGlow.position.set(0, 5.9, 1.75);
    lampGlow.scale.set(2.6, 2.6, 1);
    lg.add(lampGlow);

    scene.add(lg);
  }

  // Ambient floating ash / ember motes
  const ashCount = 140;
  const ashPositions = new Float32Array(ashCount * 3);
  for (let i = 0; i < ashCount; i++) {
    ashPositions[i * 3] = (Math.random() - 0.5) * 66;
    ashPositions[i * 3 + 1] = 0.6 + Math.random() * 8;
    ashPositions[i * 3 + 2] = (Math.random() - 0.5) * 66;
  }
  const ashGeo = new THREE.BufferGeometry();
  ashGeo.setAttribute('position', new THREE.BufferAttribute(ashPositions, 3));
  const ashMat = new THREE.PointsMaterial({
    color: 0xffa85c,
    size: 0.22,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const ashPoints = new THREE.Points(ashGeo, ashMat);
  scene.add(ashPoints);

  function updateArena(dt, time) {
    for (const f of fires) {
      const flicker = 0.85 + Math.sin(time * 13 + f.seed) * 0.14 + Math.cos(time * 23 + f.seed) * 0.08;
      f.flameOuter.scale.set(1, flicker, 1);
      f.flameOuter.rotation.y = time * 2.5 + f.seed;
      f.flameInner.scale.set(1, 0.8 + flicker * 0.28, 1);
      f.light.intensity = 9.5 + flicker * 3.5;
      f.glow.scale.setScalar(2.4 + flicker * 0.55);
    }

    for (const h of hazardLights) {
      const on = Math.sin(time * 6.5 + h.phase) > 0;
      for (const m of h.mats) {
        m.color.setHex(on ? 0xff9224 : 0x3b1f0b);
      }
    }

    const pos = ashGeo.attributes.position.array;
    for (let i = 0; i < ashCount; i++) {
      pos[i * 3] += Math.sin(time * 0.6 + i) * 0.45 * dt;
      pos[i * 3 + 1] += 0.65 * dt;
      if (pos[i * 3 + 1] > 9.5) {
        pos[i * 3 + 1] = 0.4;
      }
    }
    ashGeo.attributes.position.needsUpdate = true;
  }

  return {
    colliders,
    updateArena,
    fireGlowTex,
  };
}
