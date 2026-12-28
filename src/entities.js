import * as THREE from 'three';

// Shared geometry cache (zero runtime geometry allocations!)
const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sphere: new THREE.SphereGeometry(0.5, 12, 10),
  sphereLow: new THREE.SphereGeometry(0.5, 8, 6),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
  cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
  cone: new THREE.ConeGeometry(0.5, 1, 7),
  octa: new THREE.OctahedronGeometry(0.36, 0),
  shadowDisc: (() => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    return g;
  })(),
  hpBarBg: new THREE.PlaneGeometry(1.1, 0.14),
  hpBarFill: new THREE.PlaneGeometry(1.04, 0.09),
};

// Pre-warmed template materials so cloned instances share compiled WebGL programs
const BASE_STD_MAT = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.18 });
const DARK_ARMOR_MAT = new THREE.MeshStandardMaterial({ color: 0x1e2329, roughness: 0.65, metalness: 0.4 });
const GUNMETAL_MAT = new THREE.MeshStandardMaterial({ color: 0x454d56, roughness: 0.35, metalness: 0.75 });
const BOOT_MAT = new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: 0.85, metalness: 0.15 });
const HP_BG_MAT = new THREE.MeshBasicMaterial({ color: 0x0d1014, transparent: true, opacity: 0.75, depthTest: false });
const HP_FILL_MAT_TEMPLATE = new THREE.MeshBasicMaterial({ color: 0xee4238, depthTest: false });

export function createShadowBlob(shadowBlobTex, size = 1.6) {
  const m = new THREE.Mesh(
    GEO.shadowDisc,
    new THREE.MeshBasicMaterial({
      map: shadowBlobTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    })
  );
  m.scale.set(size, 1, size);
  m.position.y = 0.03;
  return m;
}

export function createPlayerMesh(classId, textures, skinOverride = null) {
  const root = new THREE.Group();

  const palettes = {
    commando: { armor: 0x495e45, accent: 0x324030, visor: 0xffa838, filter: 0x3ce87c },
    breacher: { armor: 0x694c3c, accent: 0x453026, visor: 0xff6230, filter: 0xffa030 },
    recon: { armor: 0x3b5566, accent: 0x253742, visor: 0x52f2b0, filter: 0x45d4ff },
  };
  const pal = skinOverride || palettes[classId] || palettes.commando;

  const armorMat = new THREE.MeshStandardMaterial({ color: pal.armor, roughness: 0.52, metalness: 0.35 });
  const accentMat = new THREE.MeshStandardMaterial({ color: pal.accent, roughness: 0.65, metalness: 0.25 });
  const visorMat = new THREE.MeshBasicMaterial({ color: pal.visor });
  const filterMat = new THREE.MeshBasicMaterial({ color: pal.filter });

  // Soft ground shadow
  root.add(createShadowBlob(textures.shadowBlobTex, 2.2));

  // Tactical ground compass ring
  const ringGeo = new THREE.RingGeometry(0.92, 1.12, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: pal.visor,
    transparent: true,
    opacity: 0.52,
    side: THREE.DoubleSide,
  });
  const groundRing = new THREE.Mesh(ringGeo, ringMat);
  groundRing.position.y = 0.05;
  root.add(groundRing);

  // Translucent Energy Shield Sphere (hidden until shield > 0)
  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.55, 18, 14),
    new THREE.MeshBasicMaterial({
      color: 0x4ee6ff,
      transparent: true,
      opacity: 0.22,
      wireframe: false,
      depthWrite: false,
    })
  );
  shieldMesh.position.y = 1.25;
  shieldMesh.visible = false;
  const shieldWire = new THREE.Mesh(
    new THREE.SphereGeometry(1.58, 12, 10),
    new THREE.MeshBasicMaterial({
      color: 0x8ef4ff,
      transparent: true,
      opacity: 0.28,
      wireframe: true,
      depthWrite: false,
    })
  );
  shieldMesh.add(shieldWire);
  root.add(shieldMesh);

  // Scale hero up for heroic readability!
  const charRoot = new THREE.Group();
  charRoot.scale.setScalar(1.26);
  root.add(charRoot);

  // Articulated legs with boots & knee pads
  const legs = new THREE.Group();
  const buildLeg = (side) => {
    const lg = new THREE.Group();
    lg.position.set(side * 0.22, 0.72, 0);

    const thigh = new THREE.Mesh(GEO.cyl, accentMat);
    thigh.scale.set(0.24, 0.42, 0.26);
    thigh.position.y = -0.2;
    thigh.castShadow = true;

    const knee = new THREE.Mesh(GEO.box, DARK_ARMOR_MAT);
    knee.scale.set(0.22, 0.16, 0.28);
    knee.position.set(0, -0.38, 0.04);

    const boot = new THREE.Mesh(GEO.box, BOOT_MAT);
    boot.scale.set(0.24, 0.34, 0.36);
    boot.position.set(0, -0.56, 0.05);
    boot.castShadow = true;

    lg.add(thigh, knee, boot);
    return lg;
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  legs.add(leftLeg, rightLeg);
  charRoot.add(legs);

  // Upper body (rotates smoothly toward aim)
  const upper = new THREE.Group();
  upper.position.y = 0.74;

  // Waist belt
  const belt = new THREE.Mesh(GEO.cyl, DARK_ARMOR_MAT);
  belt.scale.set(0.68, 0.18, 0.46);
  belt.position.y = 0.08;
  upper.add(belt);

  // Armored tactical torso
  const torso = new THREE.Mesh(GEO.box, armorMat);
  torso.scale.set(0.76, 0.7, 0.46);
  torso.position.y = 0.46;
  torso.castShadow = true;
  upper.add(torso);

  // Chest plate & glowing status strip
  const chestPlate = new THREE.Mesh(GEO.box, DARK_ARMOR_MAT);
  chestPlate.scale.set(0.62, 0.46, 0.54);
  chestPlate.position.set(0, 0.5, 0.03);
  upper.add(chestPlate);

  const chestLed = new THREE.Mesh(GEO.box, filterMat);
  chestLed.scale.set(0.18, 0.06, 0.06);
  chestLed.position.set(0, 0.62, 0.3);
  upper.add(chestLed);

  // Sculpted shoulder pauldrons
  for (const s of [-1, 1]) {
    const pauldron = new THREE.Mesh(GEO.sphere, armorMat);
    pauldron.scale.set(0.38, 0.34, 0.4);
    pauldron.position.set(s * 0.48, 0.72, 0);
    pauldron.castShadow = true;
    upper.add(pauldron);
  }

  // Tactical backpack + radio antenna + status beacon
  const pack = new THREE.Mesh(GEO.box, DARK_ARMOR_MAT);
  pack.scale.set(0.52, 0.58, 0.32);
  pack.position.set(0, 0.48, -0.35);
  pack.castShadow = true;
  upper.add(pack);

  const antenna = new THREE.Mesh(GEO.cyl6, GUNMETAL_MAT);
  antenna.scale.set(0.035, 0.65, 0.035);
  antenna.position.set(-0.2, 0.96, -0.42);
  upper.add(antenna);

  const beacon = new THREE.Mesh(GEO.sphereLow, visorMat);
  beacon.scale.setScalar(0.09);
  beacon.position.set(-0.2, 1.3, -0.42);
  upper.add(beacon);

  // Sculpted combat helmet + curved glowing visor + twin respirator filters (like our App Icon!)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.06, 0.02);

  const helmet = new THREE.Mesh(GEO.sphere, armorMat);
  helmet.scale.set(0.62, 0.58, 0.64);
  helmet.castShadow = true;
  headGroup.add(helmet);

  const helmetCrest = new THREE.Mesh(GEO.box, DARK_ARMOR_MAT);
  helmetCrest.scale.set(0.16, 0.14, 0.58);
  helmetCrest.position.set(0, 0.25, -0.02);
  headGroup.add(helmetCrest);

  const visor = new THREE.Mesh(GEO.box, visorMat);
  visor.scale.set(0.46, 0.17, 0.2);
  visor.position.set(0, 0.02, 0.24);
  headGroup.add(visor);

  const mask = new THREE.Mesh(GEO.box, DARK_ARMOR_MAT);
  mask.scale.set(0.32, 0.2, 0.24);
  mask.position.set(0, -0.14, 0.24);
  headGroup.add(mask);

  // Twin glowing emerald respirator canisters
  for (const s of [-1, 1]) {
    const canister = new THREE.Mesh(GEO.cyl, filterMat);
    canister.rotation.x = Math.PI / 2;
    canister.scale.set(0.13, 0.12, 0.13);
    canister.position.set(s * 0.22, -0.15, 0.26);
    headGroup.add(canister);
  }
  upper.add(headGroup);

  // Arms holding weapon
  const leftArm = new THREE.Mesh(GEO.cyl, armorMat);
  leftArm.rotation.x = Math.PI / 2 - 0.18;
  leftArm.scale.set(0.18, 0.62, 0.18);
  leftArm.position.set(-0.4, 0.5, 0.32);
  upper.add(leftArm);

  const rightArm = new THREE.Mesh(GEO.cyl, armorMat);
  rightArm.rotation.x = Math.PI / 2;
  rightArm.scale.set(0.19, 0.68, 0.19);
  rightArm.position.set(0.4, 0.5, 0.34);
  upper.add(rightArm);

  // Detailed Weapon Group (with recoil kickback animation!)
  const weapon = new THREE.Group();
  weapon.position.set(0.24, 0.48, 0.62);

  const gunLen = classId === 'breacher' ? 1.05 : classId === 'recon' ? 0.72 : 0.96;
  const receiver = new THREE.Mesh(GEO.box, DARK_ARMOR_MAT);
  receiver.scale.set(0.15, 0.2, gunLen * 0.62);
  receiver.position.z = 0.08;
  weapon.add(receiver);

  const barrel = new THREE.Mesh(GEO.cyl6, GUNMETAL_MAT);
  barrel.rotation.x = Math.PI / 2;
  barrel.scale.set(classId === 'breacher' ? 0.11 : 0.075, gunLen * 0.7, classId === 'breacher' ? 0.11 : 0.075);
  barrel.position.set(0, 0.04, gunLen * 0.5);
  weapon.add(barrel);

  // Underbarrel shotgun tube or rifle magazine
  if (classId === 'breacher') {
    const tube = new THREE.Mesh(GEO.cyl6, armorMat);
    tube.rotation.x = Math.PI / 2;
    tube.scale.set(0.09, gunLen * 0.55, 0.09);
    tube.position.set(0, -0.05, gunLen * 0.44);
    weapon.add(tube);
  } else {
    const mag = new THREE.Mesh(GEO.box, GUNMETAL_MAT);
    mag.scale.set(0.08, 0.26, 0.12);
    mag.position.set(0, -0.18, 0.2);
    mag.rotation.x = 0.22;
    weapon.add(mag);
  }

  // Glowing holosight optic
  const optic = new THREE.Mesh(GEO.box, visorMat);
  optic.scale.set(0.08, 0.07, 0.14);
  optic.position.set(0, 0.14, 0.1);
  weapon.add(optic);

  // Star-shaped Muzzle Flash Sprite + PointLight
  const muzzleSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.muzzleStarTex,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      opacity: 0,
    })
  );
  muzzleSprite.position.set(0, 0.04, gunLen * 0.94);
  muzzleSprite.scale.set(1.65, 1.65, 1);
  weapon.add(muzzleSprite);

  const muzzleLight = new THREE.PointLight(0xffb84c, 0, 9, 2);
  muzzleLight.position.set(0, 0.15, gunLen * 1.0);
  weapon.add(muzzleLight);

  upper.add(weapon);

  // Crisp tactical laser sight line
  const laserGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0.24, 0.5, 1.1),
    new THREE.Vector3(0.24, 0.5, 14.5),
  ]);
  const laserLine = new THREE.Line(
    laserGeo,
    new THREE.LineBasicMaterial({ color: pal.visor, transparent: true, opacity: 0.42 })
  );
  upper.add(laserLine);

  // Warm tactical headlamp glow
  const headLight = new THREE.PointLight(0xffe6bf, 6.5, 15, 1.5);
  headLight.position.set(0, 1.0, 3.6);
  upper.add(headLight);

  charRoot.add(upper);

  return {
    root,
    charRoot,
    legs,
    leftLeg,
    rightLeg,
    upper,
    weapon,
    muzzleSprite,
    muzzleLight,
    groundRing,
    shieldMesh,
    baseWeaponZ: 0.62,
  };
}

export function createZombieMesh(type, shadowBlobTex, zombiePalette = null) {
  const root = new THREE.Group();

  const configs = {
    walker: { skin: 0x769464, clothes: 0x3b403c, eye: 0xf4ea52, scale: 1.38, shadow: 1.75 },
    runner: { skin: 0x914c44, clothes: 0x2b1b1c, eye: 0xff3b30, scale: 1.28, shadow: 1.65 },
    brute: { skin: 0x5c6654, clothes: 0x2e2a26, eye: 0xff8c24, scale: 1.96, shadow: 2.6 },
    spitter: { skin: 0x4d8259, clothes: 0x1e2c24, eye: 0x56ff78, scale: 1.38, shadow: 1.85 },
    exploder: { skin: 0x6b3a2e, clothes: 0x2b1d18, eye: 0xffaa28, scale: 1.42, shadow: 1.9 },
    boss: { skin: 0x5e2c2a, clothes: 0x1d1618, eye: 0xff3a1e, scale: 2.9, shadow: 4.1 },
  };
  const baseCfg = configs[type] || configs.walker;
  const ov = zombiePalette?.[type];
  const cfg = ov ? { ...baseCfg, ...ov } : baseCfg;

  // Soft ground blob shadow (massive FPS win vs per-part real-time shadow maps!)
  root.add(createShadowBlob(shadowBlobTex, cfg.shadow));

  // Cloned from pre-warmed base material (shares GPU shader program, supports individual hit/freeze/burn tints!)
  const skinMat = BASE_STD_MAT.clone();
  skinMat.color.setHex(cfg.skin);
  skinMat.roughness = 0.78;
  const clothMat = BASE_STD_MAT.clone();
  clothMat.color.setHex(cfg.clothes);
  clothMat.roughness = 0.88;
  const eyeMat = new THREE.MeshBasicMaterial({ color: cfg.eye });

  const body = new THREE.Group();

  // Sculpted cylindrical legs
  const leftLeg = new THREE.Mesh(GEO.cyl, clothMat);
  leftLeg.scale.set(0.24, 0.7, 0.24);
  leftLeg.position.set(-0.2, 0.35, 0);

  const rightLeg = new THREE.Mesh(GEO.cyl, clothMat);
  rightLeg.scale.set(0.24, 0.7, 0.24);
  rightLeg.position.set(0.2, 0.35, 0);
  body.add(leftLeg, rightLeg);

  // Hunched sculpted torso + shoulders
  const torso = new THREE.Mesh(GEO.box, clothMat);
  const torsoW = type === 'brute' || type === 'boss' ? 0.96 : 0.72;
  torso.scale.set(torsoW, 0.76, 0.48);
  torso.position.set(0, 1.04, type === 'runner' ? 0.08 : 0.03);
  torso.rotation.x = type === 'runner' ? 0.32 : 0.12;
  body.add(torso);

  // Muscular shoulders
  for (const s of [-1, 1]) {
    const sh = new THREE.Mesh(GEO.sphereLow, skinMat);
    sh.scale.set(0.36, 0.34, 0.36);
    sh.position.set(s * (torsoW * 0.52), 1.32, 0.06);
    body.add(sh);
  }

  // Sculpted skull-like head + jaw + glowing sunken eyes
  const headZ = type === 'runner' ? 0.24 : 0.1;
  const head = new THREE.Mesh(GEO.sphere, skinMat);
  head.scale.set(0.52, 0.54, 0.52);
  head.position.set(0, 1.66, headZ);
  body.add(head);

  const jaw = new THREE.Mesh(GEO.box, skinMat);
  jaw.scale.set(0.28, 0.16, 0.26);
  jaw.position.set(0, 1.46, headZ + 0.12);
  body.add(jaw);

  const eyeL = new THREE.Mesh(GEO.box, eyeMat);
  eyeL.scale.set(0.11, 0.075, 0.1);
  eyeL.position.set(-0.11, 1.7, headZ + 0.22);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.11;
  body.add(eyeL, eyeR);

  // Reaching clawed arms
  const armX = torsoW * 0.58;
  const leftArm = new THREE.Mesh(GEO.cyl, skinMat);
  leftArm.rotation.x = Math.PI / 2 - 0.15;
  leftArm.scale.set(0.19, 0.84, 0.19);
  leftArm.position.set(-armX, 1.24, 0.42);

  const rightArm = new THREE.Mesh(GEO.cyl, skinMat);
  rightArm.rotation.x = Math.PI / 2 - 0.05;
  const bigRight = type === 'brute' || type === 'boss';
  rightArm.scale.set(bigRight ? 0.32 : 0.19, bigRight ? 0.98 : 0.84, bigRight ? 0.32 : 0.19);
  rightArm.position.set(armX, 1.22, 0.44);
  body.add(leftArm, rightArm);

  // Archetype special silhouette accents
  let pulseMat = null;

  if (type === 'runner') {
    const spineMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
    for (let i = 0; i < 3; i++) {
      const fin = new THREE.Mesh(GEO.cone, spineMat);
      fin.scale.set(0.16, 0.3, 0.22);
      fin.position.set(0, 1.38 - i * 0.22, -0.24);
      fin.rotation.x = -0.6;
      body.add(fin);
    }
  } else if (type === 'spitter') {
    const sacMat = new THREE.MeshStandardMaterial({
      color: 0x3ef06e,
      emissive: 0x1ea844,
      emissiveIntensity: 1.0,
      roughness: 0.25,
    });
    const sac1 = new THREE.Mesh(GEO.sphereLow, sacMat);
    sac1.scale.set(0.62, 0.62, 0.62);
    sac1.position.set(0.18, 1.32, -0.26);
    const sac2 = new THREE.Mesh(GEO.sphereLow, sacMat);
    sac2.scale.set(0.48, 0.48, 0.48);
    sac2.position.set(-0.22, 1.15, -0.28);
    body.add(sac1, sac2);
  } else if (type === 'exploder') {
    pulseMat = new THREE.MeshBasicMaterial({ color: 0xff7a1a });
    const belly = new THREE.Mesh(GEO.sphere, pulseMat);
    belly.scale.set(0.76, 0.72, 0.76);
    belly.position.set(0, 1.05, 0.18);
    const pustule1 = new THREE.Mesh(GEO.sphereLow, pulseMat);
    pustule1.scale.set(0.38, 0.38, 0.38);
    pustule1.position.set(0.32, 1.36, 0.08);
    const pustule2 = pustule1.clone();
    pustule2.position.set(-0.3, 1.24, -0.14);
    body.add(belly, pustule1, pustule2);
  } else if (type === 'brute' || type === 'boss') {
    const spikeMat = new THREE.MeshStandardMaterial({
      color: type === 'boss' ? 0xff5a24 : 0xc49c62,
      emissive: type === 'boss' ? 0xc42c08 : 0x38240c,
      roughness: 0.4,
    });
    for (let i = -1; i <= 1; i++) {
      const spike = new THREE.Mesh(GEO.cone, spikeMat);
      spike.scale.set(0.28, 0.65, 0.28);
      spike.position.set(i * 0.32, 1.56, -0.22);
      spike.rotation.x = -0.35;
      body.add(spike);
    }
    if (type === 'boss') {
      // Twin curved bone horns & molten chest core
      for (const s of [-1, 1]) {
        const horn = new THREE.Mesh(GEO.cone, spikeMat);
        horn.scale.set(0.2, 0.65, 0.2);
        horn.position.set(s * 0.28, 1.98, headZ);
        horn.rotation.z = -s * 0.45;
        body.add(horn);
      }
      const core = new THREE.Mesh(GEO.octa, new THREE.MeshBasicMaterial({ color: 0xff6222 }));
      core.scale.set(0.8, 0.9, 0.5);
      core.position.set(0, 1.08, 0.28);
      body.add(core);

      const auraGeo = new THREE.RingGeometry(1.15, 1.4, 32);
      auraGeo.rotateX(-Math.PI / 2);
      const aura = new THREE.Mesh(
        auraGeo,
        new THREE.MeshBasicMaterial({ color: 0xff4524, transparent: true, opacity: 0.6, side: THREE.DoubleSide })
      );
      aura.position.y = 0.06;
      root.add(aura);
    }
  }

  body.scale.setScalar(cfg.scale);
  root.add(body);

  // Overhead floating mini HP bar (shown only when wounded for clean non-cluttered look!)
  const hpGroup = new THREE.Group();
  hpGroup.position.set(0, cfg.scale * 2.18, 0);
  hpGroup.visible = false;
  const hpBg = new THREE.Mesh(GEO.hpBarBg, HP_BG_MAT);
  const hpFillMat = HP_FILL_MAT_TEMPLATE.clone();
  const hpFill = new THREE.Mesh(GEO.hpBarFill, hpFillMat);
  hpFill.position.z = 0.01;
  hpGroup.add(hpBg, hpFill);
  root.add(hpGroup);

  return {
    root,
    body,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    flashMats: [skinMat, clothMat],
    baseSkinHex: cfg.skin,
    baseClothHex: cfg.clothes,
    pulseMat,
    hpGroup,
    hpFill,
    dispose() {
      skinMat.dispose();
      clothMat.dispose();
      eyeMat.dispose();
      hpFillMat.dispose();
      if (pulseMat) pulseMat.dispose();
    },
  };
}

export function createTurretMesh(shadowBlobTex) {
  const root = new THREE.Group();
  root.add(createShadowBlob(shadowBlobTex, 1.7));

  const base = new THREE.Mesh(GEO.cyl6, DARK_ARMOR_MAT);
  base.scale.set(0.9, 0.55, 0.9);
  base.position.y = 0.28;
  root.add(base);

  const head = new THREE.Group();
  head.position.y = 0.85;

  const housing = new THREE.Mesh(GEO.box, GUNMETAL_MAT);
  housing.scale.set(0.75, 0.5, 0.85);
  head.add(housing);

  const eye = new THREE.Mesh(GEO.box, new THREE.MeshBasicMaterial({ color: 0x45f2ff }));
  eye.scale.set(0.32, 0.14, 0.12);
  eye.position.set(0, 0.12, 0.42);
  head.add(eye);

  for (const s of [-0.18, 0.18]) {
    const barrel = new THREE.Mesh(GEO.cyl6, DARK_ARMOR_MAT);
    barrel.rotation.x = Math.PI / 2;
    barrel.scale.set(0.11, 0.85, 0.11);
    barrel.position.set(s, -0.02, 0.72);
    head.add(barrel);
  }
  root.add(head);

  return { root, head };
}

export function createDroneMesh() {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(GEO.octa, GUNMETAL_MAT);
  hull.scale.set(1.25, 0.7, 1.25);
  g.add(hull);

  const core = new THREE.Mesh(GEO.sphereLow, new THREE.MeshBasicMaterial({ color: 0x52f2a5 }));
  core.scale.setScalar(0.36);
  core.position.z = 0.28;
  g.add(core);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.52, 0.055, 6, 18),
    new THREE.MeshBasicMaterial({ color: 0xffa838 })
  );
  ring.rotation.x = Math.PI / 2;
  g.add(ring);

  return g;
}

export function createSawbladeMesh() {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.78, 0.78, 0.08, 12),
    new THREE.MeshStandardMaterial({
      color: 0xe6eff5,
      emissive: 0xee6c22,
      emissiveIntensity: 0.7,
      metalness: 0.85,
      roughness: 0.2,
    })
  );
  g.add(disc);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.78, 0.07, 6, 18),
    new THREE.MeshBasicMaterial({ color: 0xffb24c })
  );
  rim.rotation.x = Math.PI / 2;
  g.add(rim);
  return g;
}

export function createPickupMesh(kind) {
  if (kind === 'medkit') {
    const g = new THREE.Group();
    const box = new THREE.Mesh(
      GEO.box,
      new THREE.MeshStandardMaterial({ color: 0xf0f5f2, roughness: 0.35, emissive: 0x164424 })
    );
    box.scale.set(0.78, 0.5, 0.65);
    g.add(box);
    const crossMat = new THREE.MeshBasicMaterial({ color: 0x32ee74 });
    const c1 = new THREE.Mesh(GEO.box, crossMat);
    c1.scale.set(0.42, 0.56, 0.14);
    const c2 = new THREE.Mesh(GEO.box, crossMat);
    c2.scale.set(0.14, 0.56, 0.42);
    g.add(c1, c2);
    return g;
  }

  if (kind === 'supply') {
    const g = new THREE.Group();
    const crate = new THREE.Mesh(
      GEO.box,
      new THREE.MeshStandardMaterial({ color: 0x45523b, emissive: 0x3b2c0a, roughness: 0.5 })
    );
    crate.scale.set(1.15, 0.88, 1.15);
    g.add(crate);

    const trim = new THREE.Mesh(GEO.box, new THREE.MeshBasicMaterial({ color: 0xffca3a }));
    trim.scale.set(1.2, 0.16, 1.2);
    g.add(trim);

    // Sky-high golden beacon beam so players spot the airdrop immediately!
    const beam = new THREE.Mesh(
      GEO.cyl,
      new THREE.MeshBasicMaterial({
        color: 0xffd24c,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      })
    );
    beam.scale.set(0.75, 16, 0.75);
    beam.position.y = 8;
    g.add(beam);
    return g;
  }

  const gemMat = new THREE.MeshBasicMaterial({
    color: kind === 'xp_big' ? 0xffbe38 : 0x45f292,
  });
  const gem = new THREE.Mesh(GEO.octa, gemMat);
  gem.scale.setScalar(kind === 'xp_big' ? 1.55 : 1.0);
  return gem;
}
