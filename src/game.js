import * as THREE from 'three';
import { buildArena, ARENA_HALF } from './arena.js';
import {
  createPlayerMesh,
  createZombieMesh,
  createDroneMesh,
  createSawbladeMesh,
  createPickupMesh,
} from './entities.js';
import { PLAYER_CLASSES, pickRandomUpgrades } from './upgrades.js';
import { InputController } from './controls.js';
import { sound } from './audio.js';

const STORAGE_KEY = 'deadzone3d_records_v1';

const ZOMBIE_STATS = {
  walker: { hp: 46, speed: 3.6, dmg: 12, radius: 0.58, xp: 14, score: 25 },
  runner: { hp: 32, speed: 6.4, dmg: 10, radius: 0.52, xp: 18, score: 35 },
  brute: { hp: 165, speed: 2.7, dmg: 24, radius: 0.92, xp: 45, score: 90 },
  spitter: { hp: 58, speed: 3.3, dmg: 14, radius: 0.58, xp: 28, score: 55 },
  boss: { hp: 920, speed: 3.2, dmg: 30, radius: 1.45, xp: 180, score: 500 },
};

const WAVE_NAMES = [
  'THÀNH PHỐ CHẾT',
  'ĐÀN SĂN MỒI TRÀN VÀO',
  'TRÙM ĐỘT BIẾN XUẤT HIỆN',
  'MƯA AXIT ĐỘC HẠI',
  'ĐÊM KHÔNG LỐI THOÁT',
  'CƠN THỊNH NỘ CỦA TRÙM',
  'VÒNG VÂY TUYỆT VỌNG',
];

export class DeadzoneGame {
  constructor(ui) {
    this.ui = ui;
    this.canvas = document.getElementById('game-canvas');
    this.radarCanvas = document.getElementById('radar-canvas');
    this.radarCtx = this.radarCanvas.getContext('2d');
    this.floatingLayer = document.getElementById('floating-layer');
    this.vignetteEl = document.getElementById('damage-vignette');

    this.state = 'title'; // 'title' | 'playing' | 'levelup' | 'paused' | 'gameover'
    this.selectedClass = 'commando';
    this.aimAssist = true;
    this.records = this._loadRecords();

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.32;

    // Scene & Atmosphere
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x131920);
    this.scene.fog = new THREE.FogExp2(0x131920, 0.0125);

    // Camera
    this.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.5, 160);
    this.camera.position.set(0, 23, 17);
    this.camera.lookAt(0, 0, 0);

    // Lighting
    const hemi = new THREE.HemisphereLight(0x88a8c8, 0x382c24, 1.45);
    this.scene.add(hemi);

    const dir = new THREE.DirectionalLight(0xffd7b0, 1.85);
    dir.position.set(18, 34, 16);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    dir.shadow.camera.near = 4;
    dir.shadow.camera.far = 92;
    const s = 34;
    dir.shadow.camera.left = -s;
    dir.shadow.camera.right = s;
    dir.shadow.camera.top = s;
    dir.shadow.camera.bottom = -s;
    dir.shadow.bias = -0.0008;
    this.scene.add(dir);

    // Build city arena
    const arena = buildArena(this.scene);
    this.colliders = arena.colliders;
    this.updateArena = arena.updateArena;
    this.fireGlowTex = arena.fireGlowTex;

    // Shared projectile/effect geometries
    this.bulletGeo = new THREE.SphereGeometry(0.16, 6, 6);
    this.acidGeo = new THREE.SphereGeometry(0.28, 8, 6);
    this.particleGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    this.grenadeGeo = new THREE.SphereGeometry(0.24, 8, 8);
    this.shockRingGeo = new THREE.RingGeometry(0.75, 1.0, 28);
    this.shockRingGeo.rotateX(-Math.PI / 2);

    // Dynamic entity container (cleared on restart)
    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    // Input controller
    this.input = new InputController(this.canvas, this.camera, {
      onDash: () => this.tryDash(),
      onGrenade: () => this.tryGrenade(),
      onPauseToggle: () => {
        if (this.state === 'playing') this.pauseGame();
        else if (this.state === 'paused') this.resumeGame();
      },
      onUpgradeKey: (idx) => {
        if (this.state === 'levelup') this.chooseUpgradeIndex(idx);
      },
    });

    // Runtime arrays & timers
    this.player = null;
    this.stats = null;
    this.upgradeLevels = {};
    this.currentUpgradeChoices = [];
    this.zombies = [];
    this.bullets = [];
    this.enemyProjectiles = [];
    this.acidPools = [];
    this.grenades = [];
    this.pickups = [];
    this.particles = [];
    this.effects = []; // expanding rings, lightning lines
    this.drones = [];
    this.sawblades = [];
    this.floatingTexts = [];

    this.time = 0;
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.wave = 1;
    this.waveSpawnQueue = [];
    this.waveSpawnTimer = 0;
    this.waveIntermission = 0;
    this.score = 0;
    this.kills = 0;
    this.hitVignetteTimer = 0;
    this.bannerTimer = 0;
    this.activeBoss = null;

    this.ui.updateRecords(this.records);
    window.addEventListener('resize', () => this._onResize());
    this._lastFrame = performance.now();
    requestAnimationFrame((t) => this._loop(t));
  }

  _loadRecords() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return { bestScore: 0, bestWave: 0 };
  }

  _saveRecords() {
    let isNew = false;
    if (this.score > this.records.bestScore) {
      this.records.bestScore = this.score;
      isNew = true;
    }
    if (this.wave > this.records.bestWave) {
      this.records.bestWave = this.wave;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.records));
    } catch (_) {}
    this.ui.updateRecords(this.records);
    return isNew;
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  setClass(classId) {
    if (PLAYER_CLASSES[classId]) this.selectedClass = classId;
  }

  setAimAssist(enabled) {
    this.aimAssist = enabled;
  }

  startGame() {
    sound.unlock();
    this._clearWorld();

    const base = PLAYER_CLASSES[this.selectedClass] || PLAYER_CLASSES.commando;
    this.stats = {
      ...base,
      pierce: 0,
      explosiveLevel: 0,
      droneCount: 0,
      sawbladeCount: 0,
      lightningLevel: 0,
      critChance: 0.1,
      magnetRadius: 4.5,
      grenadeDamage: 140,
      grenadeRadius: 4.8,
    };
    this.upgradeLevels = {};

    const pMesh = createPlayerMesh(this.selectedClass, this.fireGlowTex);
    this.worldGroup.add(pMesh.root);

    this.player = {
      mesh: pMesh,
      pos: new THREE.Vector3(0, 0, 0),
      radius: 0.62,
      hp: this.stats.maxHp,
      xp: 0,
      xpNeeded: 55,
      level: 1,
      aimAngle: 0,
      legAngle: 0,
      walkPhase: 0,
      fireTimer: 0,
      muzzleTimer: 0,
      dashTimer: 0,
      dashCooldownLeft: 0,
      dashDir: new THREE.Vector3(0, 0, 1),
      grenadeCooldownLeft: 0,
      invulnTimer: 0,
    };

    this.score = 0;
    this.kills = 0;
    this.wave = 0;
    this.activeBoss = null;
    this.hitVignetteTimer = 0;
    this.input.resetTouchSticks();
    this.state = 'playing';

    this.ui.showScreen('hud');
    this.ui.updateSkillsStrip(this.upgradeLevels);
    this._startNextWave();
    this._syncHud();
  }

  pauseGame() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.input.resetTouchSticks();
    this.ui.showScreen('pause');
  }

  resumeGame() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.ui.showScreen('hud');
  }

  returnToTitle() {
    this._clearWorld();
    this.state = 'title';
    this.ui.showScreen('title');
  }

  _clearWorld() {
    while (this.worldGroup.children.length > 0) {
      this.worldGroup.remove(this.worldGroup.children[0]);
    }
    this.zombies = [];
    this.bullets = [];
    this.enemyProjectiles = [];
    this.acidPools = [];
    this.grenades = [];
    this.pickups = [];
    this.particles = [];
    this.effects = [];
    this.drones = [];
    this.sawblades = [];
    this.floatingLayer.innerHTML = '';
    this.floatingTexts = [];
    this.vignetteEl.className = '';
  }

  _startNextWave() {
    this.wave += 1;
    const isBossWave = this.wave % 3 === 0;
    const queue = [];

    const totalBase = 10 + this.wave * 5;
    for (let i = 0; i < totalBase; i++) {
      const r = Math.random();
      if (this.wave >= 4 && r < 0.16) queue.push('spitter');
      else if (this.wave >= 2 && r < 0.34) queue.push('runner');
      else if (this.wave >= 3 && r < 0.45) queue.push('brute');
      else queue.push('walker');
    }
    if (isBossWave) {
      queue.unshift('boss');
    }

    this.waveSpawnQueue = queue;
    this.waveSpawnTimer = 0.4;
    this.waveIntermission = 0;

    const subtitle = isBossWave
      ? 'TRÙM ĐỘT BIẾN XUẤT HIỆN!'
      : WAVE_NAMES[(this.wave - 1) % WAVE_NAMES.length];
    this.ui.showWaveBanner(
      isBossWave ? 'CẢNH BÁO NGUY CẤP' : `ĐỢT TẤN CÔNG ${this.wave}`,
      `ĐỢT ${this.wave} — ${subtitle}`
    );
    this.bannerTimer = 2.6;
    sound.playWaveStart(isBossWave);
  }

  _spawnZombie(type) {
    const base = ZOMBIE_STATS[type] || ZOMBIE_STATS.walker;
    const hpScale = 1 + (this.wave - 1) * 0.18;
    const speedScale = 1 + Math.min(0.45, (this.wave - 1) * 0.035);

    // Pick spawn position near perimeter away from player
    let sx = 0;
    let sz = 0;
    for (let tries = 0; tries < 10; tries++) {
      const side = Math.floor(Math.random() * 4);
      const span = ARENA_HALF - 2.5;
      if (side === 0) { sx = (Math.random() * 2 - 1) * span; sz = -span; }
      else if (side === 1) { sx = (Math.random() * 2 - 1) * span; sz = span; }
      else if (side === 2) { sx = -span; sz = (Math.random() * 2 - 1) * span; }
      else { sx = span; sz = (Math.random() * 2 - 1) * span; }
      if (Math.hypot(sx - this.player.pos.x, sz - this.player.pos.z) > 15) break;
    }

    const mesh = createZombieMesh(type);
    mesh.root.position.set(sx, 0, sz);
    this.worldGroup.add(mesh.root);

    const maxHp = Math.round(base.hp * hpScale);
    const z = {
      type,
      mesh,
      pos: new THREE.Vector3(sx, 0, sz),
      vel: new THREE.Vector3(),
      hp: maxHp,
      maxHp,
      speed: base.speed * speedScale,
      dmg: Math.round(base.dmg * (1 + (this.wave - 1) * 0.08)),
      radius: base.radius,
      xp: base.xp,
      score: base.score,
      animPhase: Math.random() * 6,
      hitFlash: 0,
      attackCd: 0.4,
      spitCd: 1.8 + Math.random() * 1.5,
      bossTimer: 3.2,
      bossChargeTime: 0,
      bossChargeDir: new THREE.Vector3(),
      sawCooldown: 0,
    };

    this.zombies.push(z);
    if (type === 'boss') {
      this.activeBoss = z;
      this.ui.updateBossBar(z);
    }
  }

  tryDash() {
    if (this.state !== 'playing' || !this.player) return;
    if (this.player.dashCooldownLeft > 0 || this.player.dashTimer > 0) return;

    const sample = this.input.sample(this.player.pos);
    let dx = sample.moveX;
    let dz = sample.moveZ;
    if (Math.hypot(dx, dz) < 0.15) {
      dx = Math.sin(this.player.aimAngle);
      dz = Math.cos(this.player.aimAngle);
    }
    const len = Math.hypot(dx, dz) || 1;
    this.player.dashDir.set(dx / len, 0, dz / len);
    this.player.dashTimer = 0.2;
    this.player.invulnTimer = Math.max(this.player.invulnTimer, 0.28);
    this.player.dashCooldownLeft = this.stats.dashCooldown;

    sound.playDash();
    this._spawnParticles(this.player.pos.clone().setY(0.8), 0xffa638, 10, 5);
  }

  tryGrenade() {
    if (this.state !== 'playing' || !this.player) return;
    if (this.player.grenadeCooldownLeft > 0) return;

    const dirX = Math.sin(this.player.aimAngle);
    const dirZ = Math.cos(this.player.aimAngle);
    const targetDist = 10.5;
    const tx = THREE.MathUtils.clamp(this.player.pos.x + dirX * targetDist, -ARENA_HALF + 1.5, ARENA_HALF - 1.5);
    const tz = THREE.MathUtils.clamp(this.player.pos.z + dirZ * targetDist, -ARENA_HALF + 1.5, ARENA_HALF - 1.5);

    const mesh = new THREE.Mesh(
      this.grenadeGeo,
      new THREE.MeshStandardMaterial({ color: 0x3ed06e, emissive: 0x165e2d, roughness: 0.4 })
    );
    mesh.position.set(this.player.pos.x, 1.3, this.player.pos.z);
    this.worldGroup.add(mesh);

    // Warning target ring on ground
    const ring = new THREE.Mesh(
      this.shockRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0xff5a2c,
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
      })
    );
    ring.position.set(tx, 0.06, tz);
    ring.scale.setScalar(this.stats.grenadeRadius);
    this.worldGroup.add(ring);

    this.grenades.push({
      mesh,
      ring,
      start: new THREE.Vector3(this.player.pos.x, 1.3, this.player.pos.z),
      target: new THREE.Vector3(tx, 0.2, tz),
      t: 0,
      duration: 0.62,
    });

    this.player.grenadeCooldownLeft = this.stats.grenadeCooldown;
    sound.playDash();
  }

  _firePlayerWeapon() {
    const p = this.player;
    const s = this.stats;
    sound.playShot(this.selectedClass);

    p.muzzleTimer = 0.055;
    p.mesh.muzzleSprite.material.opacity = 0.95;
    p.mesh.muzzleSprite.material.rotation = Math.random() * Math.PI * 2;
    p.mesh.muzzleLight.intensity = 14;

    const muzzlePos = new THREE.Vector3(0.22, 1.15, 1.25)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), p.aimAngle)
      .add(p.pos);

    const count = s.pellets;
    for (let i = 0; i < count; i++) {
      let angleOffset = 0;
      if (count > 1) {
        const t = i / (count - 1) - 0.5;
        angleOffset = t * s.spread + (Math.random() - 0.5) * 0.03;
      } else {
        angleOffset = (Math.random() - 0.5) * s.spread;
      }

      const ang = p.aimAngle + angleOffset;
      const vx = Math.sin(ang) * s.bulletSpeed;
      const vz = Math.cos(ang) * s.bulletSpeed;

      const mat = new THREE.MeshBasicMaterial({ color: s.bulletColor });
      const bMesh = new THREE.Mesh(this.bulletGeo, mat);
      bMesh.position.copy(muzzlePos);
      bMesh.scale.set(0.85, 0.85, 2.4);
      bMesh.rotation.y = ang;
      this.worldGroup.add(bMesh);

      this.bullets.push({
        mesh: bMesh,
        pos: muzzlePos.clone(),
        vx,
        vz,
        dmg: s.damage,
        knockback: s.knockback,
        pierceLeft: s.pierce,
        explosiveLevel: s.explosiveLevel,
        lightningLevel: s.lightningLevel,
        hitSet: new Set(),
        life: 0.95,
      });
    }
  }

  _damageZombie(z, rawDmg, hitDir, knockback = 2, allowCrit = true) {
    if (z.hp <= 0) return;

    let dmg = rawDmg;
    let isCrit = false;
    if (allowCrit && Math.random() < this.stats.critChance) {
      dmg *= 2;
      isCrit = true;
    }
    dmg = Math.round(dmg);
    z.hp -= dmg;
    z.hitFlash = 0.1;

    if (hitDir) {
      const kbFactor = z.type === 'boss' ? 0.12 : z.type === 'brute' ? 0.35 : 1.0;
      z.vel.x += hitDir.x * knockback * kbFactor;
      z.vel.z += hitDir.z * knockback * kbFactor;
    }

    sound.playHit(isCrit);
    this._spawnFloatingText(
      z.pos.clone().setY(z.type === 'boss' ? 3.8 : 2.1),
      isCrit ? `${dmg}!` : `${dmg}`,
      isCrit ? 'crit' : ''
    );
    this._spawnParticles(
      z.pos.clone().setY(1.1),
      z.type === 'spitter' ? 0x45e878 : 0xaa2422,
      isCrit ? 6 : 3,
      4.5
    );

    if (z.type === 'boss') {
      this.ui.updateBossBar(z);
    }

    if (z.hp <= 0) {
      this._killZombie(z);
    }
  }

  _killZombie(z) {
    this.worldGroup.remove(z.mesh.root);
    this.kills += 1;
    this.score += z.score;

    const isBoss = z.type === 'boss';
    sound.playZombieDeath(isBoss);
    this._spawnParticles(
      z.pos.clone().setY(1.0),
      isBoss ? 0xff6228 : z.type === 'spitter' ? 0x45e878 : 0x991e1e,
      isBoss ? 26 : 10,
      isBoss ? 9 : 5.5
    );

    if (isBoss) {
      this.activeBoss = null;
      this.ui.updateBossBar(null);
      this._triggerShake(0.45, 0.8);
      this._spawnShockwave(z.pos, 7, 0xff5a28);
      // Drop shower of XP + guaranteed medkit
      for (let i = 0; i < 6; i++) {
        const off = new THREE.Vector3((Math.random() - 0.5) * 3, 0, (Math.random() - 0.5) * 3);
        this._spawnPickup('xp_big', z.pos.clone().add(off), Math.round(z.xp / 6));
      }
      this._spawnPickup('medkit', z.pos.clone(), 45);
    } else {
      this._spawnPickup(z.type === 'brute' ? 'xp_big' : 'xp', z.pos.clone(), z.xp);
      if (Math.random() < (this.player.hp < this.stats.maxHp * 0.55 ? 0.14 : 0.06)) {
        this._spawnPickup('medkit', z.pos.clone().add(new THREE.Vector3(0.5, 0, 0.4)), 30);
      }
    }
  }

  _spawnPickup(kind, pos, value) {
    const mesh = createPickupMesh(kind);
    mesh.position.set(pos.x, 0.55, pos.z);
    this.worldGroup.add(mesh);
    this.pickups.push({
      kind,
      mesh,
      pos: new THREE.Vector3(pos.x, 0.55, pos.z),
      value,
      life: 24,
      bobSeed: Math.random() * 6,
    });
  }

  _spawnParticles(origin, colorHex, count = 8, speed = 5) {
    if (this.particles.length > 160) return;
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.particleGeo, mat);
      m.position.copy(origin);
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.8);
      this.worldGroup.add(m);
      this.particles.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: 2.2 + Math.random() * 4.2,
        vz: Math.sin(ang) * spd,
        life: 0.25 + Math.random() * 0.28,
        maxLife: 0.5,
      });
    }
  }

  _spawnShockwave(pos, maxRadius, colorHex) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(this.shockRingGeo, mat);
    ring.position.set(pos.x, 0.12, pos.z);
    ring.scale.setScalar(0.5);
    this.worldGroup.add(ring);
    this.effects.push({
      kind: 'ring',
      mesh: ring,
      t: 0,
      duration: 0.34,
      maxRadius,
    });
  }

  _spawnLightningArc(fromPos, toPos) {
    const pts = [];
    const segs = 5;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = new THREE.Vector3().lerpVectors(fromPos, toPos, t);
      p.y = 1.1;
      if (i > 0 && i < segs) {
        p.x += (Math.random() - 0.5) * 0.7;
        p.z += (Math.random() - 0.5) * 0.7;
      }
      pts.push(p);
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: 0x74f2ff, transparent: true, opacity: 1 });
    const line = new THREE.Line(geo, mat);
    this.worldGroup.add(line);
    this.effects.push({
      kind: 'line',
      mesh: line,
      t: 0,
      duration: 0.15,
    });
  }

  _spawnFloatingText(worldPos, text, cls = '') {
    if (this.floatingTexts.length > 26) return;
    const el = document.createElement('div');
    el.className = `float-dmg ${cls}`.trim();
    el.textContent = text;
    this.floatingLayer.appendChild(el);
    this.floatingTexts.push({
      el,
      worldPos: worldPos.clone(),
      t: 0,
      duration: 0.65,
    });
  }

  _triggerShake(duration, intensity) {
    this.shakeTime = Math.max(this.shakeTime, duration);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  _damagePlayer(amount) {
    const p = this.player;
    if (p.invulnTimer > 0 || this.state !== 'playing') return;
    p.hp = Math.max(0, p.hp - amount);
    p.invulnTimer = 0.55;
    this.hitVignetteTimer = 0.25;
    this._triggerShake(0.22, 0.55);
    sound.playPlayerHurt();
    this._spawnFloatingText(p.pos.clone().setY(2.2), `-${amount}`, 'player-hit');

    if (p.hp <= 0) {
      this._gameOver();
    }
  }

  _gainXp(amount) {
    const p = this.player;
    p.xp += amount;
    if (p.xp >= p.xpNeeded) {
      p.xp -= p.xpNeeded;
      p.level += 1;
      p.xpNeeded = Math.round(p.xpNeeded * 1.28 + 25);
      this._openLevelUp();
    }
  }

  _openLevelUp() {
    const choices = pickRandomUpgrades(this.upgradeLevels, 3);
    if (choices.length === 0) {
      // Maxed everything: heal + bonus score
      this.player.hp = Math.min(this.stats.maxHp, this.player.hp + 30);
      this.score += 200;
      return;
    }
    this.currentUpgradeChoices = choices;
    this.state = 'levelup';
    this.input.resetTouchSticks();
    sound.playLevelUp();
    this.ui.showLevelUp(this.player.level, choices, this.upgradeLevels, (idx) => {
      this.chooseUpgradeIndex(idx);
    });
  }

  chooseUpgradeIndex(idx) {
    if (this.state !== 'levelup') return;
    const upg = this.currentUpgradeChoices[idx];
    if (!upg) return;

    this.upgradeLevels[upg.id] = (this.upgradeLevels[upg.id] || 0) + 1;
    upg.apply(this.stats, this.player);
    this._syncOrbitals();
    this.ui.updateSkillsStrip(this.upgradeLevels);

    this.state = 'playing';
    this.ui.showScreen('hud');
    this._spawnShockwave(this.player.pos, 5.2, 0xf2c94c);
    this._syncHud();
  }

  _syncOrbitals() {
    // Sync drone meshes
    while (this.drones.length < this.stats.droneCount) {
      const m = createDroneMesh();
      this.worldGroup.add(m);
      this.drones.push({ mesh: m, fireCd: 0.3 });
    }
    // Sync sawblade meshes
    while (this.sawblades.length < this.stats.sawbladeCount) {
      const m = createSawbladeMesh();
      this.worldGroup.add(m);
      this.sawblades.push({ mesh: m });
    }
  }

  _gameOver() {
    this.state = 'gameover';
    this.input.resetTouchSticks();
    const isNewRecord = this._saveRecords();
    this.ui.showGameOver({
      wave: this.wave,
      kills: this.kills,
      score: this.score,
      level: this.player.level,
      isNewRecord,
    });
  }

  _resolveObstacles(pos, radius) {
    // Arena bounds
    const limit = ARENA_HALF - radius;
    pos.x = THREE.MathUtils.clamp(pos.x, -limit, limit);
    pos.z = THREE.MathUtils.clamp(pos.z, -limit, limit);

    // Circle vs AABB pushout
    for (const c of this.colliders) {
      const cx = THREE.MathUtils.clamp(pos.x, c.minX, c.maxX);
      const cz = THREE.MathUtils.clamp(pos.z, c.minZ, c.maxZ);
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        if (distSq > 1e-6) {
          const d = Math.sqrt(distSq);
          const push = radius - d;
          pos.x += (dx / d) * push;
          pos.z += (dz / d) * push;
        } else {
          // Inside AABB fallback: push out along nearest edge
          const penL = Math.abs(pos.x - c.minX);
          const penR = Math.abs(c.maxX - pos.x);
          const penT = Math.abs(pos.z - c.minZ);
          const penB = Math.abs(c.maxZ - pos.z);
          const minPen = Math.min(penL, penR, penT, penB);
          if (minPen === penL) pos.x = c.minX - radius;
          else if (minPen === penR) pos.x = c.maxX + radius;
          else if (minPen === penT) pos.z = c.minZ - radius;
          else pos.z = c.maxZ + radius;
        }
      }
    }
  }

  _pointHitsWall(x, z) {
    if (Math.abs(x) > ARENA_HALF || Math.abs(z) > ARENA_HALF) return true;
    for (const c of this.colliders) {
      if (!c.blockBullets) continue;
      if (x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ) return true;
    }
    return false;
  }

  _detonateAoE(pos, radius, damage, colorHex = 0xff6b26) {
    sound.playExplosion(radius > 4 ? 1.15 : 0.72);
    this._spawnShockwave(pos, radius, colorHex);
    this._spawnParticles(pos.clone().setY(0.7), colorHex, radius > 4 ? 22 : 10, radius > 4 ? 10 : 6);
    if (radius > 4) this._triggerShake(0.32, 0.75);

    for (const z of this.zombies) {
      if (z.hp <= 0) continue;
      const dx = z.pos.x - pos.x;
      const dz = z.pos.z - pos.z;
      const d = Math.hypot(dx, dz);
      if (d <= radius + z.radius) {
        const falloff = 1 - Math.min(0.45, (d / (radius + z.radius)) * 0.45);
        const dir = d > 0.01 ? { x: dx / d, z: dz / d } : { x: 1, z: 0 };
        this._damageZombie(z, damage * falloff, dir, radius > 4 ? 10 : 4.5, false);
      }
    }
  }

  _updatePlaying(dt) {
    const p = this.player;
    const s = this.stats;

    // Cooldowns
    p.fireTimer = Math.max(0, p.fireTimer - dt);
    p.dashCooldownLeft = Math.max(0, p.dashCooldownLeft - dt);
    p.grenadeCooldownLeft = Math.max(0, p.grenadeCooldownLeft - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);

    if (p.muzzleTimer > 0) {
      p.muzzleTimer -= dt;
      if (p.muzzleTimer <= 0) {
        p.mesh.muzzleSprite.material.opacity = 0;
        p.mesh.muzzleLight.intensity = 0;
      }
    }

    // Input & Movement
    const inp = this.input.sample(p.pos);
    let moveMag = Math.hypot(inp.moveX, inp.moveZ);

    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.pos.x += p.dashDir.x * s.speed * 2.9 * dt;
      p.pos.z += p.dashDir.z * s.speed * 2.9 * dt;
      if (Math.random() < 0.7) {
        this._spawnParticles(p.pos.clone().setY(0.9), 0xffb852, 1, 1.5);
      }
    } else if (moveMag > 0.05) {
      const clampedMag = Math.min(1, moveMag);
      const nx = inp.moveX / moveMag;
      const nz = inp.moveZ / moveMag;
      p.pos.x += nx * s.speed * clampedMag * dt;
      p.pos.z += nz * s.speed * clampedMag * dt;
      p.legAngle = Math.atan2(nx, nz);
      p.walkPhase += dt * 13 * clampedMag;
    }

    this._resolveObstacles(p.pos, p.radius);
    p.mesh.root.position.copy(p.pos);

    // Animate survivor legs
    p.mesh.legs.rotation.y = p.legAngle;
    const stride = moveMag > 0.08 ? Math.sin(p.walkPhase) * 0.55 : 0;
    p.mesh.leftLeg.rotation.x = stride;
    p.mesh.rightLeg.rotation.x = -stride;

    // Aiming (with optional subtle mobile aim assist toward nearest zombie in cone)
    let aimAngle = Math.atan2(inp.aimX, inp.aimZ);
    if (this.aimAssist && inp.touchAiming && this.zombies.length > 0) {
      let bestZ = null;
      let bestScore = Infinity;
      for (const z of this.zombies) {
        if (z.hp <= 0) continue;
        const dx = z.pos.x - p.pos.x;
        const dz = z.pos.z - p.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 22) continue;
        const zAng = Math.atan2(dx, dz);
        let diff = Math.abs(Math.atan2(Math.sin(zAng - aimAngle), Math.cos(zAng - aimAngle)));
        if (diff < 0.28 && d + diff * 18 < bestScore) {
          bestScore = d + diff * 18;
          bestZ = zAng;
        }
      }
      if (bestZ !== null) {
        const delta = Math.atan2(Math.sin(bestZ - aimAngle), Math.cos(bestZ - aimAngle));
        aimAngle += delta * 0.55;
      }
    }
    p.aimAngle = aimAngle;
    p.mesh.upper.rotation.y = p.aimAngle;

    // Blink ring during invulnerability
    p.mesh.groundRing.material.opacity = p.invulnTimer > 0 ? 0.2 + Math.abs(Math.sin(this.time * 28)) * 0.65 : 0.45;

    // Firing
    if (inp.firing && p.fireTimer <= 0) {
      this._firePlayerWeapon();
      p.fireTimer = 1 / s.fireRate;
    }

    // Wave Spawner
    if (this.waveSpawnQueue.length > 0) {
      this.waveSpawnTimer -= dt;
      const maxActive = Math.min(46, 16 + this.wave * 3);
      if (this.waveSpawnTimer <= 0 && this.zombies.length < maxActive) {
        const nextType = this.waveSpawnQueue.shift();
        this._spawnZombie(nextType);
        this.waveSpawnTimer = Math.max(0.24, 0.92 - this.wave * 0.055);
      }
    } else if (this.zombies.length === 0) {
      this.waveIntermission += dt;
      if (this.waveIntermission >= 1.8) {
        this._startNextWave();
      }
    }

    // Update Orbiting Drones
    const droneCount = this.drones.length;
    for (let i = 0; i < droneCount; i++) {
      const dr = this.drones[i];
      const ang = this.time * 2.1 + (i / droneCount) * Math.PI * 2;
      const tx = p.pos.x + Math.cos(ang) * 2.3;
      const tz = p.pos.z + Math.sin(ang) * 2.3;
      dr.mesh.position.set(tx, 2.25 + Math.sin(this.time * 5 + i) * 0.16, tz);
      dr.mesh.rotation.y += dt * 3;
      dr.fireCd -= dt;
      if (dr.fireCd <= 0 && this.zombies.length > 0) {
        let nearest = null;
        let minDist = 17;
        for (const z of this.zombies) {
          if (z.hp <= 0) continue;
          const d = Math.hypot(z.pos.x - tx, z.pos.z - tz);
          if (d < minDist) {
            minDist = d;
            nearest = z;
          }
        }
        if (nearest) {
          dr.fireCd = 0.68;
          const bAng = Math.atan2(nearest.pos.x - tx, nearest.pos.z - tz);
          const bMesh = new THREE.Mesh(this.bulletGeo, new THREE.MeshBasicMaterial({ color: 0x52f2a5 }));
          bMesh.position.set(tx, 1.5, tz);
          bMesh.scale.set(0.75, 0.75, 2.2);
          bMesh.rotation.y = bAng;
          this.worldGroup.add(bMesh);
          this.bullets.push({
            mesh: bMesh,
            pos: new THREE.Vector3(tx, 1.5, tz),
            vx: Math.sin(bAng) * 42,
            vz: Math.cos(bAng) * 42,
            dmg: Math.round(s.damage * 0.72),
            knockback: 2.0,
            pierceLeft: 0,
            explosiveLevel: 0,
            lightningLevel: 0,
            hitSet: new Set(),
            life: 0.75,
          });
          sound.playDroneShot();
        }
      }
    }

    // Update Orbiting Sawblades
    const sawCount = this.sawblades.length;
    for (let i = 0; i < sawCount; i++) {
      const sb = this.sawblades[i];
      const ang = this.time * 4.4 + (i / sawCount) * Math.PI * 2;
      const sx = p.pos.x + Math.cos(ang) * 2.85;
      const sz = p.pos.z + Math.sin(ang) * 2.85;
      sb.mesh.position.set(sx, 0.95, sz);
      sb.mesh.rotation.y += dt * 16;

      for (const z of this.zombies) {
        if (z.hp <= 0 || z.sawCooldown > 0) continue;
        const d = Math.hypot(z.pos.x - sx, z.pos.z - sz);
        if (d < z.radius + 0.75) {
          z.sawCooldown = 0.34;
          const dir = { x: (z.pos.x - p.pos.x) / (d || 1), z: (z.pos.z - p.pos.z) / (d || 1) };
          this._damageZombie(z, Math.round(s.damage * 1.15), dir, 6, false);
        }
      }
    }

    // Update Player Bullets
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life -= dt;
      b.pos.x += b.vx * dt;
      b.pos.z += b.vz * dt;
      b.mesh.position.copy(b.pos);

      let remove = b.life <= 0 || this._pointHitsWall(b.pos.x, b.pos.z);
      if (remove && b.life > 0) {
        this._spawnParticles(b.pos, 0xffd27a, 3, 3);
      }

      if (!remove) {
        for (const z of this.zombies) {
          if (z.hp <= 0 || b.hitSet.has(z)) continue;
          const dx = z.pos.x - b.pos.x;
          const dz = z.pos.z - b.pos.z;
          const hitR = z.radius + 0.36;
          if (dx * dx + dz * dz <= hitR * hitR) {
            b.hitSet.add(z);
            const sp = Math.hypot(b.vx, b.vz) || 1;
            const dir = { x: b.vx / sp, z: b.vz / sp };
            this._damageZombie(z, b.dmg, dir, b.knockback, true);

            // Explosive shells
            if (b.explosiveLevel > 0) {
              this._detonateAoE(
                b.pos,
                2.0 + b.explosiveLevel * 0.55,
                b.dmg * (0.45 + b.explosiveLevel * 0.16),
                0xff7b29
              );
            }

            // Chain lightning
            if (b.lightningLevel > 0 && Math.random() < 0.22 + b.lightningLevel * 0.14) {
              this._triggerChainLightning(z, b.dmg * (0.55 + b.lightningLevel * 0.14), 1 + b.lightningLevel);
            }

            if (b.pierceLeft > 0) {
              b.pierceLeft -= 1;
            } else {
              remove = true;
              break;
            }
          }
        }
      }

      if (remove) {
        this.worldGroup.remove(b.mesh);
        this.bullets.splice(i, 1);
      }
    }

    // Update Grenades
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.t += dt / g.duration;
      if (g.t >= 1) {
        this._detonateAoE(g.target, s.grenadeRadius, s.grenadeDamage, 0xff6a24);
        this.worldGroup.remove(g.mesh);
        this.worldGroup.remove(g.ring);
        this.grenades.splice(i, 1);
      } else {
        g.mesh.position.lerpVectors(g.start, g.target, g.t);
        g.mesh.position.y += Math.sin(g.t * Math.PI) * 3.8;
        g.mesh.rotation.x += dt * 10;
        g.ring.material.opacity = 0.25 + Math.sin(g.t * 20) * 0.25;
      }
    }

    // Update Zombies
    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      if (z.hp <= 0) {
        this.zombies.splice(i, 1);
        continue;
      }

      z.attackCd = Math.max(0, z.attackCd - dt);
      z.sawCooldown = Math.max(0, z.sawCooldown - dt);

      // Hit flash decay
      if (z.hitFlash > 0) {
        z.hitFlash -= dt;
        const em = z.hitFlash > 0 ? 0x6b2820 : 0x000000;
        for (const m of z.mesh.flashMats) m.emissive.setHex(em);
      }

      const toPx = p.pos.x - z.pos.x;
      const toPz = p.pos.z - z.pos.z;
      const distP = Math.hypot(toPx, toPz) || 0.001;
      const dirX = toPx / distP;
      const dirZ = toPz / distP;

      let moveX = dirX * z.speed;
      let moveZ = dirZ * z.speed;

      // Spitter AI: keep medium range and spit acid
      if (z.type === 'spitter') {
        if (distP < 13.5) {
          moveX *= 0.15;
          moveZ *= 0.15;
        }
        z.spitCd -= dt;
        if (z.spitCd <= 0 && distP < 22) {
          z.spitCd = 2.6 + Math.random() * 0.9;
          this._spawnAcidProjectile(z.pos, dirX, dirZ, 13.5, z.dmg);
        }
      }

      // Boss AI: charge & radial acid nova
      if (z.type === 'boss') {
        if (z.bossChargeTime > 0) {
          z.bossChargeTime -= dt;
          moveX = z.bossChargeDir.x * z.speed * 3.1;
          moveZ = z.bossChargeDir.z * z.speed * 3.1;
          if (Math.random() < 0.6) {
            this._spawnParticles(z.pos.clone().setY(1.2), 0xff4520, 1, 3);
          }
        } else {
          z.bossTimer -= dt;
          if (z.bossTimer <= 0) {
            z.bossTimer = 4.2;
            if (Math.random() < 0.5) {
              // Radial acid barrage
              const orbs = 10;
              for (let k = 0; k < orbs; k++) {
                const ang = (k / orbs) * Math.PI * 2 + this.time;
                this._spawnAcidProjectile(z.pos, Math.sin(ang), Math.cos(ang), 11.5, 16);
              }
              this._spawnShockwave(z.pos, 4.5, 0x45e878);
            } else {
              // Charge lunge
              z.bossChargeDir.set(dirX, 0, dirZ);
              z.bossChargeTime = 0.65;
              this._spawnShockwave(z.pos, 3.6, 0xff3b24);
            }
          }
        }
      }

      // Soft swarm separation
      for (let j = 0; j < this.zombies.length; j++) {
        if (i === j) continue;
        const o = this.zombies[j];
        if (o.hp <= 0) continue;
        const sx = z.pos.x - o.pos.x;
        const sz = z.pos.z - o.pos.z;
        const minSep = z.radius + o.radius + 0.15;
        const dSq = sx * sx + sz * sz;
        if (dSq > 0.0001 && dSq < minSep * minSep) {
          const d = Math.sqrt(dSq);
          const push = (minSep - d) * 3.4;
          moveX += (sx / d) * push;
          moveZ += (sz / d) * push;
        }
      }

      // Apply knockback decay + velocity
      z.pos.x += (moveX + z.vel.x) * dt;
      z.pos.z += (moveZ + z.vel.z) * dt;
      z.vel.multiplyScalar(Math.max(0, 1 - dt * 9));

      this._resolveObstacles(z.pos, z.radius);
      z.mesh.root.position.copy(z.pos);
      z.mesh.root.rotation.y = Math.atan2(dirX, dirZ);

      // Walk & arm sway animation
      z.animPhase += dt * (z.type === 'runner' ? 14 : 7.5);
      const sw = Math.sin(z.animPhase);
      z.mesh.leftLeg.rotation.x = sw * 0.55;
      z.mesh.rightLeg.rotation.x = -sw * 0.55;
      z.mesh.body.rotation.z = sw * 0.07;

      // Melee contact damage
      if (distP < z.radius + p.radius + 0.16 && z.attackCd <= 0) {
        z.attackCd = 0.75;
        this._damagePlayer(z.dmg);
      }
    }

    // Enemy Acid Projectiles
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = this.enemyProjectiles[i];
      ep.life -= dt;
      ep.pos.x += ep.vx * dt;
      ep.pos.z += ep.vz * dt;
      ep.mesh.position.copy(ep.pos);

      let remove = ep.life <= 0 || this._pointHitsWall(ep.pos.x, ep.pos.z);
      const dp = Math.hypot(ep.pos.x - p.pos.x, ep.pos.z - p.pos.z);
      if (dp < p.radius + 0.42) {
        this._damagePlayer(ep.dmg);
        remove = true;
      }

      if (remove) {
        this._spawnAcidPool(ep.pos);
        this.worldGroup.remove(ep.mesh);
        this.enemyProjectiles.splice(i, 1);
      }
    }

    // Toxic Acid Pools
    for (let i = this.acidPools.length - 1; i >= 0; i--) {
      const pool = this.acidPools[i];
      pool.life -= dt;
      if (pool.life <= 0) {
        this.worldGroup.remove(pool.mesh);
        this.acidPools.splice(i, 1);
      } else {
        pool.mesh.material.opacity = Math.min(0.55, pool.life * 0.3);
        const dp = Math.hypot(pool.pos.x - p.pos.x, pool.pos.z - p.pos.z);
        if (dp < pool.radius && p.dashTimer <= 0) {
          this._damagePlayer(8);
        }
      }
    }

    // Pickups (magnetic pull toward player)
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.life -= dt;
      pk.mesh.rotation.y += dt * 2.8;
      pk.mesh.position.y = 0.55 + Math.sin(this.time * 4.5 + pk.bobSeed) * 0.14;

      const dx = p.pos.x - pk.pos.x;
      const dz = p.pos.z - pk.pos.z;
      const d = Math.hypot(dx, dz);

      if (d < s.magnetRadius) {
        const pull = 16 * dt;
        pk.pos.x += (dx / (d || 1)) * pull;
        pk.pos.z += (dz / (d || 1)) * pull;
        pk.mesh.position.x = pk.pos.x;
        pk.mesh.position.z = pk.pos.z;
      }

      if (d < p.radius + 0.65) {
        if (pk.kind === 'medkit') {
          const healed = Math.min(s.maxHp - p.hp, pk.value);
          p.hp += healed;
          sound.playPickup('medkit');
          this._spawnFloatingText(p.pos.clone().setY(2.2), `+${Math.round(pk.value)} HP`, 'heal');
        } else {
          sound.playPickup('xp');
          this._gainXp(pk.value);
        }
        this.worldGroup.remove(pk.mesh);
        this.pickups.splice(i, 1);
      } else if (pk.life <= 0) {
        this.worldGroup.remove(pk.mesh);
        this.pickups.splice(i, 1);
      }
    }

    // Update HUD & Radar
    this._syncHud();
    this._drawRadar();
  }

  _spawnAcidProjectile(origin, dirX, dirZ, speed, dmg) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x52ff7d });
    const mesh = new THREE.Mesh(this.acidGeo, mat);
    mesh.position.set(origin.x, 1.2, origin.z);
    this.worldGroup.add(mesh);
    this.enemyProjectiles.push({
      mesh,
      pos: new THREE.Vector3(origin.x, 1.2, origin.z),
      vx: dirX * speed,
      vz: dirZ * speed,
      dmg,
      life: 1.55,
    });
  }

  _spawnAcidPool(pos) {
    if (this.acidPools.length > 10) return;
    const radius = 1.65;
    const geo = new THREE.CircleGeometry(radius, 18);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x38d964,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos.x, 0.05, pos.z);
    this.worldGroup.add(mesh);
    this.acidPools.push({
      mesh,
      pos: new THREE.Vector3(pos.x, 0, pos.z),
      radius,
      life: 3.4,
    });
  }

  _triggerChainLightning(firstTarget, dmg, jumps) {
    let curr = firstTarget;
    const visited = new Set([firstTarget]);
    sound.playZap();
    for (let j = 0; j < jumps; j++) {
      let next = null;
      let minDist = 8.5;
      for (const z of this.zombies) {
        if (z.hp <= 0 || visited.has(z)) continue;
        const d = Math.hypot(z.pos.x - curr.pos.x, z.pos.z - curr.pos.z);
        if (d < minDist) {
          minDist = d;
          next = z;
        }
      }
      if (!next) break;
      visited.add(next);
      this._spawnLightningArc(curr.pos, next.pos);
      this._damageZombie(next, dmg, null, 0, false);
      curr = next;
    }
  }

  _updateEffects(dt) {
    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.worldGroup.remove(pt.mesh);
        this.particles.splice(i, 1);
      } else {
        pt.vy -= 14 * dt;
        pt.mesh.position.x += pt.vx * dt;
        pt.mesh.position.y = Math.max(0.08, pt.mesh.position.y + pt.vy * dt);
        pt.mesh.position.z += pt.vz * dt;
        pt.mesh.scale.setScalar(Math.max(0.1, pt.life / pt.maxLife));
      }
    }

    // Rings & lightning lines
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const ef = this.effects[i];
      ef.t += dt / ef.duration;
      if (ef.t >= 1) {
        this.worldGroup.remove(ef.mesh);
        if (ef.kind === 'line') ef.mesh.geometry.dispose();
        this.effects.splice(i, 1);
      } else if (ef.kind === 'ring') {
        const sc = 0.5 + ef.t * ef.maxRadius;
        ef.mesh.scale.setScalar(sc);
        ef.mesh.material.opacity = (1 - ef.t) * 0.85;
      } else if (ef.kind === 'line') {
        ef.mesh.material.opacity = 1 - ef.t;
      }
    }

    // Floating 2D text projection
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.t += dt / ft.duration;
      if (ft.t >= 1) {
        ft.el.remove();
        this.floatingTexts.splice(i, 1);
      } else {
        ft.worldPos.y += dt * 1.8;
        const proj = ft.worldPos.clone().project(this.camera);
        const sx = (proj.x * 0.5 + 0.5) * w;
        const sy = (-proj.y * 0.5 + 0.5) * h;
        ft.el.style.left = `${sx}px`;
        ft.el.style.top = `${sy}px`;
        ft.el.style.opacity = `${1 - ft.t * ft.t}`;
      }
    }

    // Vignette & Banner timers
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.ui.hideWaveBanner();
    }

    if (this.hitVignetteTimer > 0) {
      this.hitVignetteTimer -= dt;
      this.vignetteEl.className = 'hit';
    } else if (this.player && this.state === 'playing' && this.player.hp <= this.stats.maxHp * 0.3) {
      this.vignetteEl.className = 'low-hp';
    } else {
      this.vignetteEl.className = '';
    }
  }

  _updateCamera(dt) {
    if (this.state === 'title' || !this.player) {
      const ang = this.time * 0.14;
      this.camera.position.set(Math.sin(ang) * 26, 20, Math.cos(ang) * 26);
      this.camera.lookAt(0, 1.5, 0);
      return;
    }

    const p = this.player;
    const lookX = Math.sin(p.aimAngle) * 2.4;
    const lookZ = Math.cos(p.aimAngle) * 2.4;
    const targetX = p.pos.x + lookX;
    const targetZ = p.pos.z + lookZ;

    const desiredPos = new THREE.Vector3(targetX, 22.5, targetZ + 15.5);
    this.camera.position.lerp(desiredPos, Math.min(1, dt * 6.5));

    // Screen shake
    if (this.shakeTime > 0) {
      this.shakeTime -= dt;
      const mag = this.shakeIntensity * (this.shakeTime > 0 ? 1 : 0);
      this.camera.position.x += (Math.random() - 0.5) * mag;
      this.camera.position.y += (Math.random() - 0.5) * mag * 0.5;
    }

    this.camera.lookAt(targetX, 0.5, targetZ - 0.5);
  }

  _syncHud() {
    if (!this.player) return;
    const remaining = this.waveSpawnQueue.length + this.zombies.length;
    this.ui.updateHud({
      hp: Math.ceil(this.player.hp),
      maxHp: this.stats.maxHp,
      xpRatio: this.player.xp / this.player.xpNeeded,
      level: this.player.level,
      wave: this.wave,
      remaining,
      score: this.score,
      kills: this.kills,
      dashCdLeft: this.player.dashCooldownLeft,
      dashCdMax: this.stats.dashCooldown,
      grenadeCdLeft: this.player.grenadeCooldownLeft,
      grenadeCdMax: this.stats.grenadeCooldown,
    });
  }

  _drawRadar() {
    if (!this.player) return;
    const ctx = this.radarCtx;
    const size = this.radarCanvas.width;
    const half = size / 2;
    const scale = (half - 6) / ARENA_HALF;

    ctx.clearRect(0, 0, size, size);

    // Subtle radar rings
    ctx.strokeStyle = 'rgba(240, 236, 225, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(half, half, half * 0.45, 0, Math.PI * 2);
    ctx.arc(half, half, half * 0.85, 0, Math.PI * 2);
    ctx.stroke();

    // Obstacles
    ctx.fillStyle = 'rgba(130, 140, 148, 0.35)';
    for (const c of this.colliders) {
      const x = half + c.minX * scale;
      const y = half + c.minZ * scale;
      const w = (c.maxX - c.minX) * scale;
      const h = (c.maxZ - c.minZ) * scale;
      ctx.fillRect(x, y, Math.max(2, w), Math.max(2, h));
    }

    // Medkits
    ctx.fillStyle = '#3dd072';
    for (const pk of this.pickups) {
      if (pk.kind !== 'medkit') continue;
      ctx.fillRect(half + pk.pos.x * scale - 2, half + pk.pos.z * scale - 2, 4, 4);
    }

    // Zombies
    for (const z of this.zombies) {
      const rx = half + z.pos.x * scale;
      const ry = half + z.pos.z * scale;
      ctx.fillStyle = z.type === 'boss' ? '#ff9c38' : z.type === 'spitter' ? '#45e878' : '#e03e3e';
      ctx.beginPath();
      ctx.arc(rx, ry, z.type === 'boss' ? 4.5 : 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player + aim indicator
    const px = half + this.player.pos.x * scale;
    const py = half + this.player.pos.z * scale;
    ctx.strokeStyle = 'rgba(255, 180, 72, 0.7)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.sin(this.player.aimAngle) * 10, py + Math.cos(this.player.aimAngle) * 10);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px, py, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));
    const dt = Math.min(0.05, (now - this._lastFrame) / 1000);
    this._lastFrame = now;

    this.time += dt;
    this.updateArena(dt, this.time);

    if (this.state === 'playing') {
      this._updatePlaying(dt);
    }
    this._updateEffects(dt);
    this._updateCamera(dt);

    this.renderer.render(this.scene, this.camera);
  }
}
