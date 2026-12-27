import * as THREE from 'three';

// Shared geometry cache for performance on iOS GPU
const geoCache = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sphere: new THREE.SphereGeometry(0.5, 10, 8),
  octa: new THREE.OctahedronGeometry(0.32, 0),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
};

export function createPlayerMesh(classId, muzzleGlowTex) {
  const root = new THREE.Group();

  const armorColors = {
    commando: 0x3f4f3c,
    breacher: 0x524034,
    recon: 0x324652,
  };
  const visorColors = {
    commando: 0xffa638,
    breacher: 0xff6230,
    recon: 0x52e09b,
  };

  const armorMat = new THREE.MeshStandardMaterial({
    color: armorColors[classId] || 0x3f4f3c,
    roughness: 0.6,
    metalness: 0.25,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.8 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x525860, metalness: 0.65, roughness: 0.35 });
  const visorMat = new THREE.MeshBasicMaterial({ color: visorColors[classId] || 0xffa638 });

  // Ground tactical indicator ring
  const ringGeo = new THREE.RingGeometry(0.78, 0.96, 28);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: visorColors[classId] || 0xffa638,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
  });
  const groundRing = new THREE.Mesh(ringGeo, ringMat);
  groundRing.position.y = 0.04;
  root.add(groundRing);

  // Legs group (rotates toward movement direction)
  const legs = new THREE.Group();
  const leftLeg = new THREE.Mesh(geoCache.box, darkMat);
  leftLeg.scale.set(0.28, 0.72, 0.3);
  leftLeg.position.set(-0.2, 0.36, 0);
  leftLeg.castShadow = true;

  const rightLeg = leftLeg.clone();
  rightLeg.position.x = 0.2;
  legs.add(leftLeg, rightLeg);
  root.add(legs);

  // Upper body group (rotates smoothly toward aim direction)
  const upper = new THREE.Group();
  upper.position.y = 0.72;

  // Armored torso
  const torso = new THREE.Mesh(geoCache.box, armorMat);
  torso.scale.set(0.76, 0.76, 0.48);
  torso.position.y = 0.38;
  torso.castShadow = true;
  upper.add(torso);

  // Tactical vest plate
  const vest = new THREE.Mesh(geoCache.box, darkMat);
  vest.scale.set(0.62, 0.52, 0.54);
  vest.position.y = 0.4;
  upper.add(vest);

  // Backpack
  const pack = new THREE.Mesh(geoCache.box, armorMat);
  pack.scale.set(0.5, 0.56, 0.28);
  pack.position.set(0, 0.42, -0.34);
  pack.castShadow = true;
  upper.add(pack);

  // Helmet + glowing tactical visor
  const head = new THREE.Mesh(geoCache.box, armorMat);
  head.scale.set(0.52, 0.48, 0.54);
  head.position.set(0, 1.0, 0);
  head.castShadow = true;
  upper.add(head);

  const visor = new THREE.Mesh(geoCache.box, visorMat);
  visor.scale.set(0.42, 0.16, 0.12);
  visor.position.set(0, 1.0, 0.25);
  upper.add(visor);

  // Arms holding weapon
  const leftArm = new THREE.Mesh(geoCache.box, armorMat);
  leftArm.scale.set(0.22, 0.24, 0.62);
  leftArm.position.set(-0.42, 0.48, 0.32);
  upper.add(leftArm);

  const rightArm = new THREE.Mesh(geoCache.box, armorMat);
  rightArm.scale.set(0.22, 0.24, 0.66);
  rightArm.position.set(0.42, 0.48, 0.34);
  upper.add(rightArm);

  // Weapon assembly
  const weapon = new THREE.Group();
  weapon.position.set(0.22, 0.48, 0.68);
  const gunLen = classId === 'breacher' ? 0.95 : classId === 'recon' ? 0.65 : 0.88;
  const barrel = new THREE.Mesh(geoCache.box, metalMat);
  barrel.scale.set(0.14, 0.18, gunLen);
  barrel.position.z = gunLen * 0.25;
  barrel.castShadow = true;
  weapon.add(barrel);

  // Muzzle flash sprite + point light
  const muzzleSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: muzzleGlowTex,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      opacity: 0,
    })
  );
  muzzleSprite.position.set(0, 0.04, gunLen * 0.82);
  muzzleSprite.scale.set(1.25, 1.25, 1);
  weapon.add(muzzleSprite);

  const muzzleLight = new THREE.PointLight(0xffb44c, 0, 8, 2);
  muzzleLight.position.set(0, 0.15, gunLen * 0.9);
  weapon.add(muzzleLight);

  upper.add(weapon);

  // Subtle tactical laser sight line on ground/forward
  const laserPts = [new THREE.Vector3(0.22, 0.48, 1.05), new THREE.Vector3(0.22, 0.48, 13.5)];
  const laserGeo = new THREE.BufferGeometry().setFromPoints(laserPts);
  const laserMat = new THREE.LineBasicMaterial({
    color: 0xff6f2e,
    transparent: true,
    opacity: 0.38,
  });
  const laserLine = new THREE.Line(laserGeo, laserMat);
  upper.add(laserLine);

  // Subtle flashlight glow cone ahead of player
  const headLight = new THREE.PointLight(0xffe0b2, 5.5, 13, 1.6);
  headLight.position.set(0, 0.9, 3.2);
  upper.add(headLight);

  root.add(upper);

  return {
    root,
    legs,
    leftLeg,
    rightLeg,
    upper,
    weapon,
    muzzleSprite,
    muzzleLight,
    groundRing,
  };
}

export function createZombieMesh(type) {
  const root = new THREE.Group();

  const palette = {
    walker: { skin: 0x6b7f5e, clothes: 0x3b3d3a, eye: 0xe6d94c, scale: 1.0 },
    runner: { skin: 0x7b4c45, clothes: 0x2a1d1c, eye: 0xff3b30, scale: 0.92 },
    brute: { skin: 0x555c4d, clothes: 0x2b2926, eye: 0xff8024, scale: 1.55 },
    spitter: { skin: 0x4b7054, clothes: 0x222c26, eye: 0x56ff78, scale: 1.02 },
    boss: { skin: 0x4a2a28, clothes: 0x1e1818, eye: 0xff381e, scale: 2.35 },
  };
  const cfg = palette[type] || palette.walker;

  const skinMat = new THREE.MeshStandardMaterial({
    color: cfg.skin,
    roughness: 0.82,
    emissive: 0x000000,
  });
  const clothMat = new THREE.MeshStandardMaterial({
    color: cfg.clothes,
    roughness: 0.9,
    emissive: 0x000000,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: cfg.eye });

  const body = new THREE.Group();

  // Legs
  const leftLeg = new THREE.Mesh(geoCache.box, clothMat);
  leftLeg.scale.set(0.24, 0.68, 0.26);
  leftLeg.position.set(-0.18, 0.34, 0);
  leftLeg.castShadow = true;
  const rightLeg = leftLeg.clone();
  rightLeg.position.x = 0.18;
  body.add(leftLeg, rightLeg);

  // Torso
  const torso = new THREE.Mesh(geoCache.box, clothMat);
  torso.scale.set(type === 'brute' || type === 'boss' ? 0.92 : 0.68, 0.74, 0.44);
  torso.position.y = 1.02;
  torso.castShadow = true;
  body.add(torso);

  // Head
  const head = new THREE.Mesh(geoCache.box, skinMat);
  head.scale.set(0.46, 0.46, 0.46);
  head.position.set(0, 1.62, type === 'runner' ? 0.14 : 0.04);
  head.castShadow = true;
  body.add(head);

  // Glowing eyes
  const eyeL = new THREE.Mesh(geoCache.box, eyeMat);
  eyeL.scale.set(0.1, 0.07, 0.08);
  eyeL.position.set(-0.11, 1.66, (type === 'runner' ? 0.14 : 0.04) + 0.22);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.11;
  body.add(eyeL, eyeR);

  // Outstretched arms
  const leftArm = new THREE.Mesh(geoCache.box, skinMat);
  leftArm.scale.set(0.2, 0.2, 0.76);
  leftArm.position.set(-(type === 'brute' || type === 'boss' ? 0.56 : 0.44), 1.22, 0.36);
  leftArm.castShadow = true;
  const rightArm = leftArm.clone();
  rightArm.position.x = -leftArm.position.x;
  body.add(leftArm, rightArm);

  // Type-specific silhouettes
  if (type === 'spitter') {
    const sacMat = new THREE.MeshStandardMaterial({
      color: 0x3ee068,
      emissive: 0x1b7a34,
      emissiveIntensity: 0.9,
      roughness: 0.3,
    });
    const sac1 = new THREE.Mesh(geoCache.sphere, sacMat);
    sac1.scale.set(0.48, 0.48, 0.48);
    sac1.position.set(0.16, 1.26, -0.26);
    const sac2 = sac1.clone();
    sac2.scale.set(0.36, 0.36, 0.36);
    sac2.position.set(-0.18, 1.12, -0.28);
    body.add(sac1, sac2);
  }

  if (type === 'brute' || type === 'boss') {
    const spikeMat = new THREE.MeshStandardMaterial({
      color: type === 'boss' ? 0xff5a28 : 0x7c7666,
      emissive: type === 'boss' ? 0xaa2608 : 0x000000,
      roughness: 0.5,
    });
    for (let i = -1; i <= 1; i++) {
      const spike = new THREE.Mesh(geoCache.octa, spikeMat);
      spike.scale.set(0.55, 1.1, 0.55);
      spike.position.set(i * 0.26, 1.48, -0.24);
      body.add(spike);
    }
  }

  if (type === 'boss') {
    // Boss ground aura ring
    const auraGeo = new THREE.RingGeometry(0.95, 1.15, 32);
    auraGeo.rotateX(-Math.PI / 2);
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0xff4224,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    const aura = new THREE.Mesh(auraGeo, auraMat);
    aura.position.y = 0.05;
    root.add(aura);
  }

  body.scale.setScalar(cfg.scale);
  root.add(body);

  return {
    root,
    body,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    flashMats: [skinMat, clothMat],
  };
}

export function createDroneMesh() {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(
    geoCache.octa,
    new THREE.MeshStandardMaterial({ color: 0x3b444d, metalness: 0.7, roughness: 0.3 })
  );
  hull.scale.set(1.1, 0.65, 1.1);
  g.add(hull);

  const core = new THREE.Mesh(geoCache.sphere, new THREE.MeshBasicMaterial({ color: 0x52f2a5 }));
  core.scale.setScalar(0.32);
  core.position.z = 0.26;
  g.add(core);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.45, 0.05, 6, 16),
    new THREE.MeshBasicMaterial({ color: 0xffa638 })
  );
  ring.rotation.x = Math.PI / 2;
  g.add(ring);

  return g;
}

export function createSawbladeMesh() {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.68, 0.08, 10),
    new THREE.MeshStandardMaterial({
      color: 0xdbe3ea,
      emissive: 0xea6f28,
      emissiveIntensity: 0.55,
      metalness: 0.8,
      roughness: 0.2,
    })
  );
  g.add(disc);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.06, 6, 16),
    new THREE.MeshBasicMaterial({ color: 0xffa042 })
  );
  rim.rotation.x = Math.PI / 2;
  g.add(rim);
  return g;
}

export function createPickupMesh(kind) {
  if (kind === 'medkit') {
    const g = new THREE.Group();
    const box = new THREE.Mesh(
      geoCache.box,
      new THREE.MeshStandardMaterial({ color: 0xedf2ee, roughness: 0.4, emissive: 0x12331c })
    );
    box.scale.set(0.62, 0.42, 0.52);
    g.add(box);
    const crossMat = new THREE.MeshBasicMaterial({ color: 0x2ee06c });
    const c1 = new THREE.Mesh(geoCache.box, crossMat);
    c1.scale.set(0.34, 0.46, 0.12);
    const c2 = new THREE.Mesh(geoCache.box, crossMat);
    c2.scale.set(0.12, 0.46, 0.34);
    g.add(c1, c2);
    return g;
  }

  // XP crystal gem
  const gemMat = new THREE.MeshBasicMaterial({
    color: kind === 'xp_big' ? 0xffb830 : 0x45e88b,
  });
  const gem = new THREE.Mesh(geoCache.octa, gemMat);
  gem.scale.setScalar(kind === 'xp_big' ? 1.35 : 0.85);
  return gem;
}
