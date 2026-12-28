import * as THREE from 'three';
import {
  createAsphaltTexture,
  createConcreteTexture,
  createBuildingTexture,
  createGlowSpriteTexture,
  createSmokeTexture,
  createShadowBlobTexture,
  createRingTexture,
  createMuzzleStarTexture,
} from './textures.js';

export const ARENA_HALF = 31;

export function buildArena(scene) {
  const colliders = [];
  const fires = [];
  const hazardLights = [];
  const explosiveBarrels = [];
  const pulseProps = [];
  let policeLightbar = null;

  const concreteTex = createConcreteTexture();
  const buildingTex = createBuildingTexture();
  const fireGlowTex = createGlowSpriteTexture('#ff9c38', 'rgba(255,60,10,0)');
  const lampGlowTex = createGlowSpriteTexture('#ffe1a8', 'rgba(255,190,90,0)');
  const smokeTex = createSmokeTexture();
  const shadowBlobTex = createShadowBlobTexture();
  const ringTex = createRingTexture('#ff8c38');
  const muzzleStarTex = createMuzzleStarTexture();

  // Map-specific group (swapped cleanly when user changes level/map!)
  const mapGroup = new THREE.Group();
  scene.add(mapGroup);

  const groundMat = new THREE.MeshStandardMaterial({
    map: createAsphaltTexture('city'),
    roughness: 0.78,
    metalness: 0.14,
  });
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA_HALF * 2 + 4, ARENA_HALF * 2 + 4),
    groundMat
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const outerMat = new THREE.MeshStandardMaterial({ color: 0x13171d, roughness: 1 });
  const outerGround = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), outerMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.06;
  scene.add(outerGround);

  // Perimeter walls & skyline
  const wallMat = new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.85, metalness: 0.1 });
  const wallLen = ARENA_HALF * 2 + 2;
  for (const wc of [
    { x: 0, z: -ARENA_HALF - 0.8, w: wallLen, d: 1.6 },
    { x: 0, z: ARENA_HALF + 0.8, w: wallLen, d: 1.6 },
    { x: -ARENA_HALF - 0.8, z: 0, w: 1.6, d: wallLen },
    { x: ARENA_HALF + 0.8, z: 0, w: 1.6, d: wallLen },
  ]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(wc.w, 2.8, wc.d), wallMat);
    m.position.set(wc.x, 1.4, wc.z);
    m.receiveShadow = true;
    scene.add(m);
  }

  const bldgMat = new THREE.MeshStandardMaterial({ map: buildingTex, roughness: 0.9, metalness: 0.08 });
  const darkRoofMat = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.95 });
  for (const [bx, bz, bw, bh, bd] of [
    [-46, -42, 16, 28, 14],
    [-22, -46, 18, 22, 14],
    [4, -48, 20, 34, 16],
    [28, -46, 16, 24, 14],
    [48, -40, 16, 30, 16],
    [-48, -14, 14, 26, 18],
    [-48, 14, 15, 31, 18],
    [48, -12, 14, 23, 18],
    [48, 16, 16, 29, 18],
    [-44, 44, 18, 24, 16],
    [-18, 48, 18, 20, 14],
    [16, 48, 20, 26, 14],
    [44, 44, 18, 27, 16],
  ]) {
    const b = new THREE.Mesh(
      new THREE.BoxGeometry(bw, bh, bd),
      [bldgMat, bldgMat, darkRoofMat, darkRoofMat, bldgMat, bldgMat]
    );
    b.position.set(bx, bh / 2, bz);
    scene.add(b);
  }

  // Shared asset geometries/materials for dynamic map rebuilds
  const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.34, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x141618, roughness: 0.95 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1a2832, roughness: 0.25, metalness: 0.7 });
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0x4c352a, roughness: 0.78, metalness: 0.4 });
  const flameOuterMat = new THREE.MeshBasicMaterial({ color: 0xff5a18, transparent: true, opacity: 0.88 });
  const flameInnerMat = new THREE.MeshBasicMaterial({ color: 0xffd862, transparent: true, opacity: 0.96 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x353b42, metalness: 0.6, roughness: 0.5 });

  const redDrumMat = new THREE.MeshStandardMaterial({
    color: 0xcc2626,
    emissive: 0x330808,
    roughness: 0.5,
    metalness: 0.45,
  });
  const hazardBandMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
  const redDrumGeo = new THREE.CylinderGeometry(0.48, 0.5, 1.35, 12);
  const bandGeo = new THREE.CylinderGeometry(0.505, 0.505, 0.22, 12);
  const redBeaconGeo = new THREE.RingGeometry(0.62, 0.78, 20);
  redBeaconGeo.rotateX(-Math.PI / 2);
  const redBeaconMat = new THREE.MeshBasicMaterial({
    color: 0xff4230,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
  });

  // Floating embers / spores
  const ashCount = 150;
  const ashPositions = new Float32Array(ashCount * 3);
  for (let i = 0; i < ashCount; i++) {
    ashPositions[i * 3] = (Math.random() - 0.5) * 66;
    ashPositions[i * 3 + 1] = 0.5 + Math.random() * 9;
    ashPositions[i * 3 + 2] = (Math.random() - 0.5) * 66;
  }
  const ashGeo = new THREE.BufferGeometry();
  ashGeo.setAttribute('position', new THREE.BufferAttribute(ashPositions, 3));
  const ashMat = new THREE.PointsMaterial({
    color: 0xffb266,
    size: 0.26,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  scene.add(new THREE.Points(ashGeo, ashMat));

  function addBoxObstacle(x, z, w, h, d, rotY, mat, blockBullets = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, h / 2, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mapGroup.add(mesh);

    const cos = Math.abs(Math.cos(rotY));
    const sin = Math.abs(Math.sin(rotY));
    const halfW = (w / 2) * cos + (d / 2) * sin;
    const halfD = (w / 2) * sin + (d / 2) * cos;
    colliders.push({
      minX: x - halfW,
      maxX: x + halfW,
      minZ: z - halfD,
      maxZ: z + halfD,
      blockBullets,
    });
  }

  function addWreckedCar(x, z, rotY, bodyColor, opts = {}) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotY;

    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.65, metalness: 0.38 });
    const trimMat = new THREE.MeshStandardMaterial({
      color: opts.police ? 0xe6e8ec : 0x3b2c25,
      roughness: 0.7,
    });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.88, 4.8), bodyMat);
    chassis.position.y = 0.78;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    group.add(chassis);

    if (opts.police) {
      const doorBand = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.65, 2.0), trimMat);
      doorBand.position.set(0, 0.8, -0.1);
      group.add(doorBand);
    }

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.74, 2.35), glassMat);
    cabin.position.set(0, 1.54, -0.15);
    cabin.castShadow = true;
    group.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.14, 2.15), trimMat);
    roof.position.set(0, 1.94, -0.15);
    group.add(roof);

    for (const [wx, wy, wz] of [
      [-1.1, 0.45, 1.45],
      [1.1, 0.45, 1.45],
      [-1.1, 0.45, -1.45],
      [1.1, 0.45, -1.45],
    ]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, wy, wz);
      group.add(w);
    }

    if (opts.police) {
      const bar = new THREE.Group();
      bar.position.set(0, 2.12, -0.15);
      const redMat = new THREE.MeshBasicMaterial({ color: 0xff2b38 });
      const blueMat = new THREE.MeshBasicMaterial({ color: 0x2688ff });
      const redBulb = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.18, 0.28), redMat);
      redBulb.position.x = -0.36;
      const blueBulb = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.18, 0.28), blueMat);
      blueBulb.position.x = 0.36;
      bar.add(redBulb, blueBulb);
      const redLight = new THREE.PointLight(0xff2b38, 12, 16, 1.8);
      redLight.position.set(-0.5, 0.5, 0);
      const blueLight = new THREE.PointLight(0x288eff, 12, 16, 1.8);
      blueLight.position.set(0.5, 0.5, 0);
      bar.add(redLight, blueLight);
      group.add(bar);
      policeLightbar = { redMat, blueMat, redLight, blueLight };
    } else if (opts.hasHazard) {
      const bulbMat = new THREE.MeshBasicMaterial({ color: 0xff9224 });
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.12), bulbMat);
      b1.position.set(-0.75, 0.88, 2.42);
      const b2 = b1.clone();
      b2.position.x = 0.75;
      group.add(b1, b2);
      hazardLights.push({ mats: [bulbMat], phase: Math.random() * 6 });
    }

    mapGroup.add(group);
    const cos = Math.abs(Math.cos(rotY));
    const sin = Math.abs(Math.sin(rotY));
    colliders.push({
      minX: x - (1.3 * cos + 2.55 * sin),
      maxX: x + (1.3 * cos + 2.55 * sin),
      minZ: z - (1.3 * sin + 2.55 * cos),
      maxZ: z + (1.3 * sin + 2.55 * cos),
      blockBullets: true,
    });
  }

  function addBurningBarrel(fx, fz, lightColor = 0xff7828) {
    const g = new THREE.Group();
    g.position.set(fx, 0, fz);

    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.52, 1.28, 10), barrelMat);
    drum.position.y = 0.64;
    g.add(drum);

    const flameOuter = new THREE.Mesh(new THREE.ConeGeometry(0.46, 1.3, 7), flameOuterMat);
    flameOuter.position.y = 1.74;
    g.add(flameOuter);

    const flameInner = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.85, 6), flameInnerMat);
    flameInner.position.y = 1.56;
    g.add(flameInner);

    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: fireGlowTex,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        opacity: 0.9,
      })
    );
    glow.position.y = 1.9;
    glow.scale.set(3.2, 3.2, 1);
    g.add(glow);

    const smokes = [];
    for (let s = 0; s < 2; s++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: smokeTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.3,
          color: 0x3b3f45,
        })
      );
      sp.position.y = 2.2 + s * 1.4;
      sp.scale.setScalar(1.4 + s * 0.6);
      g.add(sp);
      smokes.push({ sprite: sp, phase: s * 0.5 + Math.random() * 0.4 });
    }

    const light = new THREE.PointLight(lightColor, 12, 16, 1.7);
    light.position.y = 2.2;
    g.add(light);

    mapGroup.add(g);
    fires.push({ flameOuter, flameInner, glow, light, smokes, seed: Math.random() * 20 });
    colliders.push({ minX: fx - 0.68, maxX: fx + 0.68, minZ: fz - 0.68, maxZ: fz + 0.68, blockBullets: false });
  }

  function addGlowingVat(x, z, colorHex = 0x32f282) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const capMat = new THREE.MeshStandardMaterial({ color: 0x353c40, metalness: 0.7, roughness: 0.35 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 0.5, 14), capMat);
    base.position.y = 0.25;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.45, 14), capMat);
    top.position.y = 3.2;
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.88, 0.88, 2.55, 14),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.78 })
    );
    core.position.y = 1.72;
    const light = new THREE.PointLight(colorHex, 14, 15, 1.6);
    light.position.y = 2.2;
    g.add(base, core, top, light);
    mapGroup.add(g);

    pulseProps.push({ mesh: core, light, seed: Math.random() * 10 });
    colliders.push({ minX: x - 1.25, maxX: x + 1.25, minZ: z - 1.25, maxZ: z + 1.25, blockBullets: true });
  }

  function addFuelBarrel(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const drum = new THREE.Mesh(redDrumGeo, redDrumMat);
    drum.position.y = 0.68;
    const band = new THREE.Mesh(bandGeo, hazardBandMat);
    band.position.y = 0.72;
    const ring = new THREE.Mesh(redBeaconGeo, redBeaconMat);
    ring.position.y = 0.05;
    g.add(drum, band, ring);
    mapGroup.add(g);
    explosiveBarrels.push({
      mesh: g,
      pos: new THREE.Vector3(x, 0, z),
      hp: 30,
      alive: true,
      radius: 0.65,
    });
  }

  function addStreetlamps(colorHex = 0xffe1a8) {
    for (const [lx, lz, rot] of [
      [-22, -22, 0.78],
      [22, -22, -0.78],
      [-22, 22, 2.35],
      [22, 22, -2.35],
    ]) {
      const lg = new THREE.Group();
      lg.position.set(lx, 0, lz);
      lg.rotation.y = rot;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 6.4, 8), poleMat);
      pole.position.y = 3.2;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 2.1), poleMat);
      arm.position.set(0, 6.3, 0.95);
      const lampGlow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: lampGlowTex,
          color: colorHex,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          transparent: true,
          opacity: 0.85,
        })
      );
      lampGlow.position.set(0, 6.05, 1.85);
      lampGlow.scale.set(3.2, 3.2, 1);
      lg.add(pole, arm, lampGlow);
      mapGroup.add(lg);
    }
  }

  function rebuildMap(mapId = 'city') {
    while (mapGroup.children.length > 0) mapGroup.remove(mapGroup.children[0]);
    colliders.length = 0;
    fires.length = 0;
    hazardLights.length = 0;
    explosiveBarrels.length = 0;
    pulseProps.length = 0;
    policeLightbar = null;

    // Update ground texture cleanly
    if (groundMat.map) groundMat.map.dispose();
    groundMat.map = createAsphaltTexture(mapId);
    groundMat.needsUpdate = true;

    if (mapId === 'biolab') {
      outerMat.color.setHex(0x0b1612);
      ashMat.color.setHex(0x56ff9a);

      // Bio-Lab Glowing Toxic Containment Vats
      addGlowingVat(-12.5, -12.5, 0x35f282);
      addGlowingVat(12.5, -12.5, 0x35f282);
      addGlowingVat(-12.5, 12.5, 0x35f282);
      addGlowingVat(12.5, 12.5, 0x35f282);

      // Low lab steel tables / cover barriers
      const labMat = new THREE.MeshStandardMaterial({ color: 0x32423d, metalness: 0.45, roughness: 0.55 });
      addBoxObstacle(0, -16.5, 5.2, 1.25, 1.2, 0, labMat, false);
      addBoxObstacle(0, 16.5, 5.2, 1.25, 1.2, 0, labMat, false);
      addBoxObstacle(-17.5, 0, 1.2, 1.25, 5.2, 0, labMat, false);
      addBoxObstacle(17.5, 0, 1.2, 1.25, 5.2, 0, labMat, false);
      addStreetlamps(0xa6ffd0);
    } else if (mapId === 'harbor') {
      outerMat.color.setHex(0x0b111c);
      ashMat.color.setHex(0x78b8ff);

      // Massive Shipping Containers forming tactical avenues
      const cRed = new THREE.MeshStandardMaterial({ color: 0x87322c, roughness: 0.72, metalness: 0.35 });
      const cBlue = new THREE.MeshStandardMaterial({ color: 0x2a4e78, roughness: 0.72, metalness: 0.35 });
      const cGold = new THREE.MeshStandardMaterial({ color: 0x99732a, roughness: 0.72, metalness: 0.35 });

      addBoxObstacle(-14, -12, 6.2, 2.7, 2.5, 0.15, cRed, true);
      addBoxObstacle(14, -12, 6.2, 2.7, 2.5, -0.2, cBlue, true);
      addBoxObstacle(-14, 13, 2.5, 2.7, 6.2, 0.12, cGold, true);
      addBoxObstacle(14, 13, 2.5, 2.7, 6.2, -0.15, cRed, true);
      addBoxObstacle(0, -18, 4.8, 1.25, 1.1, 0, wallMat, false);
      addBoxObstacle(0, 18, 4.8, 1.25, 1.1, 0, wallMat, false);

      addBurningBarrel(-8.5, 0, 0x5aa6ff);
      addBurningBarrel(8.5, 0, 0x5aa6ff);
      addStreetlamps(0xb4d6ff);
    } else if (mapId === 'reactor') {
      outerMat.color.setHex(0x1a0b0b);
      ashMat.color.setHex(0xff7738);

      // Molten Reactor Cooling Towers & Pylons
      addGlowingVat(-13.5, -13.5, 0xff5a22);
      addGlowingVat(13.5, -13.5, 0xff5a22);
      addGlowingVat(-13.5, 13.5, 0xff5a22);
      addGlowingVat(13.5, 13.5, 0xff5a22);

      addBurningBarrel(-7.5, -7.5, 0xff4c1a);
      addBurningBarrel(7.5, -7.5, 0xff4c1a);
      addBurningBarrel(-7.5, 7.5, 0xff4c1a);
      addBurningBarrel(7.5, 7.5, 0xff4c1a);

      const steelMat = new THREE.MeshStandardMaterial({ color: 0x3a2b2b, metalness: 0.65, roughness: 0.45 });
      addBoxObstacle(0, -17.5, 5.2, 1.25, 1.1, 0, steelMat, false);
      addBoxObstacle(0, 17.5, 5.2, 1.25, 1.1, 0, steelMat, false);
      addStreetlamps(0xffae78);
    } else {
      // Classic City Intersection
      outerMat.color.setHex(0x13171d);
      ashMat.color.setHex(0xffb266);

      addWreckedCar(-13.5, -12, 0.45, 0x1f2833, { police: true });
      addWreckedCar(14.5, -11.5, -0.58, 0x62463a, { hasHazard: true });
      addWreckedCar(-14.5, 13.5, 1.25, 0x3f4e45, {});
      addWreckedCar(13.5, 14, -1.1, 0x5c5544, { hasHazard: true });

      addBoxObstacle(0, -17, 4.8, 1.25, 1.1, 0, wallMat, false);
      addBoxObstacle(0, 17, 4.8, 1.25, 1.1, 0, wallMat, false);
      addBoxObstacle(-18, 0, 4.8, 1.25, 1.1, Math.PI / 2, wallMat, false);
      addBoxObstacle(18, 0, 4.8, 1.25, 1.1, Math.PI / 2, wallMat, false);

      addBurningBarrel(-8.8, -8.8);
      addBurningBarrel(8.8, -8.8);
      addBurningBarrel(-8.8, 8.8);
      addBurningBarrel(8.8, 8.8);
      addStreetlamps(0xffe1a8);
    }

    // Explosive Red Fuel Barrels on every map!
    for (const [bx, bz] of [
      [0, -9.5],
      [0, 9.5],
      [-11.5, 0],
      [11.5, 0],
      [-20, -16],
      [20, 16],
    ]) {
      addFuelBarrel(bx, bz);
    }
  }

  function resetExplosiveBarrels() {
    for (const b of explosiveBarrels) {
      b.hp = 30;
      b.alive = true;
      b.mesh.visible = true;
    }
  }

  rebuildMap('city');

  function updateArena(dt, time) {
    for (const f of fires) {
      const flicker = 0.86 + Math.sin(time * 14 + f.seed) * 0.14 + Math.cos(time * 24 + f.seed) * 0.08;
      f.flameOuter.scale.set(1, flicker, 1);
      f.flameOuter.rotation.y = time * 2.8 + f.seed;
      f.flameInner.scale.set(1, 0.82 + flicker * 0.26, 1);
      f.light.intensity = 10.5 + flicker * 3.8;
      f.glow.scale.setScalar(2.7 + flicker * 0.65);

      for (const sm of f.smokes) {
        sm.phase = (sm.phase + dt * 0.42) % 1;
        sm.sprite.position.y = 1.9 + sm.phase * 3.2;
        sm.sprite.position.x = Math.sin(time * 1.4 + sm.phase * 6) * 0.35;
        sm.sprite.scale.setScalar(1.0 + sm.phase * 1.8);
        sm.sprite.material.opacity = Math.sin(sm.phase * Math.PI) * 0.34;
      }
    }

    for (const pv of pulseProps) {
      const s = 0.94 + Math.sin(time * 3.4 + pv.seed) * 0.08;
      pv.mesh.scale.set(s, 1, s);
      pv.light.intensity = 12 + Math.sin(time * 4 + pv.seed) * 3.5;
    }

    if (policeLightbar) {
      const redOn = Math.floor(time * 7) % 2 === 0;
      policeLightbar.redMat.color.setHex(redOn ? 0xff2838 : 0x3b0c10);
      policeLightbar.blueMat.color.setHex(redOn ? 0x0c1e3b : 0x2692ff);
      policeLightbar.redLight.intensity = redOn ? 16 : 0;
      policeLightbar.blueLight.intensity = redOn ? 0 : 16;
    }

    for (const h of hazardLights) {
      const on = Math.sin(time * 6.5 + h.phase) > 0;
      for (const m of h.mats) m.color.setHex(on ? 0xff9424 : 0x3b1f0b);
    }

    const pos = ashGeo.attributes.position.array;
    for (let i = 0; i < ashCount; i++) {
      pos[i * 3] += Math.sin(time * 0.7 + i) * 0.55 * dt;
      pos[i * 3 + 1] += 0.72 * dt;
      if (pos[i * 3 + 1] > 9.8) pos[i * 3 + 1] = 0.4;
    }
    ashGeo.attributes.position.needsUpdate = true;
  }

  return {
    colliders,
    explosiveBarrels,
    resetExplosiveBarrels,
    rebuildMap,
    updateArena,
    textures: {
      fireGlowTex,
      smokeTex,
      shadowBlobTex,
      ringTex,
      muzzleStarTex,
    },
  };
}
