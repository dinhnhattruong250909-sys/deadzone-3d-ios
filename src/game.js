import * as THREE from 'three';
import { buildArena, ARENA_HALF } from './arena.js';
import {
  createPlayerMesh,
  createZombieMesh,
  createTurretMesh,
  createDroneMesh,
  createSawbladeMesh,
  createPickupMesh,
} from './entities.js';
import { PLAYER_CLASSES, pickRandomUpgrades } from './upgrades.js';
import { MAPS, DIFFICULTIES, HERO_SKINS, ZOMBIE_SKINS, ARMORY_UPGRADES } from './catalog.js';
import { InputController } from './controls.js';
import { sound } from './audio.js';

const STORAGE_KEY = 'deadzone3d_save_v3';

const ZOMBIE_STATS = {
  walker: { hp: 52, speed: 3.7, dmg: 12, radius: 0.78, xp: 15, score: 25 },
  runner: { hp: 38, speed: 6.5, dmg: 11, radius: 0.72, xp: 20, score: 40 },
  brute: { hp: 195, speed: 2.8, dmg: 25, radius: 1.18, xp: 52, score: 100 },
  spitter: { hp: 66, speed: 3.4, dmg: 14, radius: 0.8, xp: 32, score: 60 },
  exploder: { hp: 58, speed: 5.0, dmg: 26, radius: 0.85, xp: 36, score: 75 },
  boss: { hp: 1150, speed: 3.3, dmg: 32, radius: 1.75, xp: 220, score: 600 },
};

const WAVE_NAMES = [
  'THÀNH PHỐ CHẾT',
  'ĐÀN SĂN MỒI TRÀN VÀO',
  'TRÙM ĐỘT BIẾN XUẤT HIỆN',
  'MƯA AXIT & CẢM TỬ ĐỘC',
  'ĐÊM KHÔNG LỐI THOÁT',
  'CƠN THỊNH NỘ CỦA TRÙM',
  'VÒNG VÂY TUYỆT VỌNG',
];

function lerpAngle(current, target, t) {
  const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + diff * t;
}

export class DeadzoneGame {
  constructor(ui) {
    this.ui = ui;
    this.canvas = document.getElementById('game-canvas');
    this.radarCanvas = document.getElementById('radar-canvas');
    this.radarCtx = this.radarCanvas.getContext('2d');
    this.floatingLayer = document.getElementById('floating-layer');
    this.vignetteEl = document.getElementById('damage-vignette');

    this.state = 'title';
    this.selectedClass = 'commando';
    this.selectedMapId = 'city';
    this.selectedDifficultyId = 'normal';
    this.selectedHeroSkinId = 'default';
    this.selectedZombieSkinId = 'classic';
    this.gameMode = 'stage'; // 'stage' | 'endless'
    this.aimAssist = true;
    this.saveData = this._loadSave();

    // High-FPS WebGL Renderer
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.38;

    // Scene & Dusk Atmosphere
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x141b24);
    this.scene.fog = new THREE.FogExp2(0x141b24, 0.0115);

    // Closer Heroic Isometric Camera
    this.camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.5, 160);
    this.camera.position.set(0, 18.5, 14.5);
    this.camera.lookAt(0, 0, 0);
    this.camLookTarget = new THREE.Vector3(0, 0.6, 0);
    this.camAimOffset = new THREE.Vector3(0, 0, 0);

    // Rich Dusk + Rim Lighting
    this.hemiLight = new THREE.HemisphereLight(0x90b2d8, 0x3b2d24, 1.5);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xffdcb8, 1.95);
    this.dirLight.position.set(16, 32, 16);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 4;
    this.dirLight.shadow.camera.far = 86;
    const s = 34;
    this.dirLight.shadow.camera.left = -s;
    this.dirLight.shadow.camera.right = s;
    this.dirLight.shadow.camera.top = s;
    this.dirLight.shadow.camera.bottom = -s;
    this.dirLight.shadow.bias = -0.0008;
    this.scene.add(this.dirLight);

    // Build Living Arena
    const arena = buildArena(this.scene);
    this.colliders = arena.colliders;
    this.explosiveBarrels = arena.explosiveBarrels;
    this.resetExplosiveBarrels = arena.resetExplosiveBarrels;
    this.rebuildMap = arena.rebuildMap;
    this.updateArena = arena.updateArena;
    this.textures = arena.textures;

    // Dynamic world root & lobby showcase root
    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);
    this.showcaseGroup = new THREE.Group();
    this.scene.add(this.showcaseGroup);
    this.showcaseAnimItems = [];

    // Pre-allocated shared geometries & materials
    this._initSharedPools();

    // Input controller
    this.input = new InputController(this.canvas, this.camera, {
      onDash: () => this.tryDash(),
      onGrenade: () => this.tryGrenade(),
      onCryo: () => this.tryCryoNova(),
      onStrike: () => this.tryOrbitalStrike(),
      onPauseToggle: () => {
        if (this.state === 'playing') this.pauseGame();
        else if (this.state === 'paused') this.resumeGame();
      },
      onUpgradeKey: (idx) => {
        if (this.state === 'levelup') this.chooseUpgradeIndex(idx);
      },
    });

    // Runtime state
    this.player = null;
    this.stats = null;
    this.upgradeLevels = {};
    this.currentUpgradeChoices = [];
    this.zombies = [];
    this.bullets = [];
    this.enemyProjectiles = [];
    this.hazards = [];
    this.grenades = [];
    this.strikes = [];
    this.turrets = [];
    this.pickups = [];
    this.effects = [];
    this.drones = [];
    this.sawblades = [];

    this.time = 0;
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.wave = 1;
    this.waveSpawnQueue = [];
    this.waveSpawnTimer = 0;
    this.waveIntermission = 0;
    this.score = 0;
    this.kills = 0;
    this.runCredits = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.overdriveTimer = 0;
    this.supplyDropTimer = 18;
    this.turretSpawnTimer = 5;
    this.hitVignetteTimer = 0;
    this.bannerTimer = 0;
    this.radarAccum = 0;
    this.activeBoss = null;

    this._projVec = new THREE.Vector3();
    this._applyMapAtmosphere(this.selectedMapId);
    this._refreshLobbyShowcase();
    this.ui.updateRecords(this.saveData);
    window.addEventListener('resize', () => this._onResize());
    this._lastFrame = performance.now();
    requestAnimationFrame((t) => this._loop(t));
  }

  _initSharedPools() {
    // Geometries
    this.tracerGeo = new THREE.BoxGeometry(0.14, 0.14, 1.35);
    this.acidGeo = new THREE.SphereGeometry(0.32, 8, 6);
    this.grenadeGeo = new THREE.SphereGeometry(0.28, 8, 8);
    this.poolDiscGeo = new THREE.CircleGeometry(1, 20);
    this.poolDiscGeo.rotateX(-Math.PI / 2);
    this.ringPlaneGeo = new THREE.PlaneGeometry(2, 2);
    this.ringPlaneGeo.rotateX(-Math.PI / 2);
    this.beamGeo = new THREE.CylinderGeometry(1, 1.35, 32, 16, 1, true);
    this.shellGeo = new THREE.BoxGeometry(0.08, 0.08, 0.18);

    // Shared bullet/hazard materials
    this.sharedMats = {
      bulletAmber: new THREE.MeshBasicMaterial({ color: 0xffd362 }),
      bulletOrange: new THREE.MeshBasicMaterial({ color: 0xff8a3d }),
      bulletFrost: new THREE.MeshBasicMaterial({ color: 0x62ebff }),
      bulletFire: new THREE.MeshBasicMaterial({ color: 0xff5a22 }),
      bulletDrone: new THREE.MeshBasicMaterial({ color: 0x52f2a5 }),
      bulletTurret: new THREE.MeshBasicMaterial({ color: 0x6ce8ff }),
      acidBall: new THREE.MeshBasicMaterial({ color: 0x52ff7d }),
      grenade: new THREE.MeshStandardMaterial({ color: 0x3ed06e, emissive: 0x16682e, roughness: 0.35 }),
      shellBrass: new THREE.MeshBasicMaterial({ color: 0xdfb957 }),
    };

    // Pre-allocated Particle Pool (220 glowing/smoke/spark sprites + shells, ZERO GC!)
    this.particlePool = [];
    const poolGroup = new THREE.Group();
    this.scene.add(poolGroup);
    this.poolGroup = poolGroup;

    for (let i = 0; i < 180; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.textures.fireGlowTex,
        color: 0xffffff,
        transparent: true,
        opacity: 1,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      poolGroup.add(sp);
      this.particlePool.push({
        active: false,
        isSmoke: false,
        obj: sp,
        mat,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: 10,
        life: 0,
        maxLife: 0.4,
        startScale: 0.5,
        endScale: 0.05,
      });
    }

    // 40 Smoke Puff sprites (normal alpha blending for rich explosion depth!)
    this.smokePool = [];
    for (let i = 0; i < 40; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.textures.smokeTex,
        color: 0x525860,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      poolGroup.add(sp);
      this.smokePool.push({
        active: false,
        obj: sp,
        mat,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.7,
        startScale: 0.8,
        endScale: 2.6,
      });
    }

    // 32 Brass shell casings pool
    this.shellPool = [];
    for (let i = 0; i < 32; i++) {
      const m = new THREE.Mesh(this.shellGeo, this.sharedMats.shellBrass);
      m.visible = false;
      poolGroup.add(m);
      this.shellPool.push({ active: false, obj: m, vx: 0, vy: 0, vz: 0, life: 0 });
    }

    // Pre-allocated Floating Text DOM Pool (28 recycled nodes using GPU translate3d!)
    this.floatPool = [];
    this.floatingLayer.innerHTML = '';
    for (let i = 0; i < 28; i++) {
      const el = document.createElement('div');
      el.className = 'float-dmg';
      el.style.display = 'none';
      this.floatingLayer.appendChild(el);
      this.floatPool.push({
        active: false,
        el,
        worldPos: new THREE.Vector3(),
        t: 0,
        duration: 0.65,
      });
    }
  }

  _loadSave() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          bestScore: parsed.bestScore || 0,
          bestWave: parsed.bestWave || 0,
          credits: parsed.credits || 0,
          clearedMaps: parsed.clearedMaps || {},
          armory: parsed.armory || { vitality: 0, firepower: 0, agility: 0, tech: 0, greed: 0 },
        };
      }
    } catch (_) {}
    return {
      bestScore: 0,
      bestWave: 0,
      credits: 120,
      clearedMaps: {},
      armory: { vitality: 0, firepower: 0, agility: 0, tech: 0, greed: 0 },
    };
  }

  _persistSave(isVictory = false) {
    let isNew = false;
    if (this.score > this.saveData.bestScore) {
      this.saveData.bestScore = this.score;
      isNew = true;
    }
    if (this.wave > this.saveData.bestWave) this.saveData.bestWave = this.wave;
    this.saveData.credits = (this.saveData.credits || 0) + this.runCredits;
    if (isVictory) {
      this.saveData.clearedMaps[this.selectedMapId] = true;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.saveData));
    } catch (_) {}
    this.ui.updateRecords(this.saveData);
    return isNew;
  }

  buyArmoryUpgrade(id) {
    const def = ARMORY_UPGRADES.find((u) => u.id === id);
    if (!def) return false;
    const rank = this.saveData.armory[id] || 0;
    if (rank >= def.maxRank) return false;
    const cost = def.baseCost + rank * def.stepCost;
    if (this.saveData.credits < cost) return false;
    this.saveData.credits -= cost;
    this.saveData.armory[id] = rank + 1;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.saveData));
    } catch (_) {}
    sound.playPickup('supply');
    this.ui.updateRecords(this.saveData);
    return true;
  }

  _onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
  }

  _getMap() {
    return MAPS.find((m) => m.id === this.selectedMapId) || MAPS[0];
  }

  _getDifficulty() {
    return DIFFICULTIES.find((d) => d.id === this.selectedDifficultyId) || DIFFICULTIES[1];
  }

  _getHeroSkin() {
    return HERO_SKINS.find((s) => s.id === this.selectedHeroSkinId) || HERO_SKINS[0];
  }

  _getZombieSkin() {
    return ZOMBIE_SKINS.find((s) => s.id === this.selectedZombieSkinId) || ZOMBIE_SKINS[0];
  }

  _applyMapAtmosphere(mapId) {
    const m = MAPS.find((x) => x.id === mapId) || MAPS[0];
    this.scene.background.setHex(m.bgHex);
    this.scene.fog.color.setHex(m.bgHex);
    this.scene.fog.density = m.fogDensity;
    this.hemiLight.color.setHex(m.hemiSky);
    this.hemiLight.groundColor.setHex(m.hemiGround);
    this.dirLight.color.setHex(m.dirColor);
  }

  _clearShowcase() {
    while (this.showcaseGroup.children.length > 0) {
      this.showcaseGroup.remove(this.showcaseGroup.children[0]);
    }
    this.showcaseAnimItems = [];
  }

  _refreshLobbyShowcase() {
    this._clearShowcase();
    if (this.state !== 'title') return;

    const heroSkin = this._getHeroSkin().override;
    const heroMesh = createPlayerMesh(this.selectedClass, this.textures, heroSkin);
    heroMesh.root.position.set(0, 0, 2.2);
    this.showcaseGroup.add(heroMesh.root);
    this.showcaseAnimItems.push({ kind: 'hero', mesh: heroMesh });

    const zPal = this._getZombieSkin().palette;
    const zConfigs = [
      { type: 'walker', x: -3.4, z: -2.4, rot: 0.45 },
      { type: 'brute', x: 3.6, z: -3.0, rot: -0.5 },
      { type: 'runner', x: 0.4, z: -4.4, rot: 0.05 },
    ];
    for (const zc of zConfigs) {
      const zm = createZombieMesh(zc.type, this.textures.shadowBlobTex, zPal);
      zm.root.position.set(zc.x, 0, zc.z);
      zm.root.rotation.y = zc.rot;
      this.showcaseGroup.add(zm.root);
      this.showcaseAnimItems.push({ kind: 'zombie', mesh: zm, seed: Math.random() * 6 });
    }
  }

  setClass(classId) {
    if (PLAYER_CLASSES[classId]) {
      this.selectedClass = classId;
      this._refreshLobbyShowcase();
    }
  }

  setMap(mapId) {
    if (MAPS.some((m) => m.id === mapId)) {
      this.selectedMapId = mapId;
      this.rebuildMap(mapId);
      this._applyMapAtmosphere(mapId);
      this._refreshLobbyShowcase();
    }
  }

  setDifficulty(diffId) {
    if (DIFFICULTIES.some((d) => d.id === diffId)) {
      this.selectedDifficultyId = diffId;
    }
  }

  setHeroSkin(skinId) {
    if (HERO_SKINS.some((s) => s.id === skinId)) {
      this.selectedHeroSkinId = skinId;
      this._refreshLobbyShowcase();
    }
  }

  setZombieSkin(skinId) {
    if (ZOMBIE_SKINS.some((s) => s.id === skinId)) {
      this.selectedZombieSkinId = skinId;
      this._refreshLobbyShowcase();
    }
  }

  setGameMode(mode) {
    this.gameMode = mode === 'endless' ? 'endless' : 'stage';
  }

  setAimAssist(enabled) {
    this.aimAssist = enabled;
  }

  startGame(overrideMode = null) {
    if (overrideMode) this.gameMode = overrideMode;
    sound.unlock();
    this._clearShowcase();
    this._clearWorld();
    this.rebuildMap(this.selectedMapId);
    this._applyMapAtmosphere(this.selectedMapId);
    this.resetExplosiveBarrels();

    const base = PLAYER_CLASSES[this.selectedClass] || PLAYER_CLASSES.commando;
    const arm = this.saveData.armory || {};
    const cdMult = 1 - (arm.tech || 0) * 0.06;

    this.stats = {
      ...base,
      maxHp: base.maxHp + (arm.vitality || 0) * 10,
      damage: base.damage * (1 + (arm.firepower || 0) * 0.07),
      speed: base.speed * (1 + (arm.agility || 0) * 0.04),
      dashCooldown: base.dashCooldown * cdMult,
      grenadeCooldown: base.grenadeCooldown * cdMult,
      cryoCooldown: base.cryoCooldown * cdMult,
      strikeCooldown: base.strikeCooldown * cdMult,
      pierce: 0,
      ricochet: 0,
      explosiveLevel: 0,
      frostLevel: 0,
      burnLevel: 0,
      droneCount: 0,
      sawbladeCount: 0,
      turretLevel: 0,
      lightningLevel: 0,
      flameDashLevel: 0,
      clusterGrenadeLevel: 0,
      vampLevel: 0,
      maxShield: 0,
      critChance: 0.12,
      magnetRadius: 5.2,
      grenadeDamage: 165 * (1 + (arm.firepower || 0) * 0.07),
      grenadeRadius: 5.2,
    };
    this.upgradeLevels = {};

    const pMesh = createPlayerMesh(this.selectedClass, this.textures, this._getHeroSkin().override);
    this.worldGroup.add(pMesh.root);

    this.player = {
      mesh: pMesh,
      pos: new THREE.Vector3(0, 0, 0),
      velX: 0,
      velZ: 0,
      radius: 0.72,
      hp: this.stats.maxHp,
      shield: 0,
      shieldRegenDelay: 0,
      xp: 0,
      xpNeeded: 55,
      level: 1,
      aimAngle: 0,
      legAngle: 0,
      walkPhase: 0,
      recoil: 0,
      fireTimer: 0,
      muzzleTimer: 0,
      dashTimer: 0,
      dashTrailAccum: 0,
      dashCooldownLeft: 0,
      dashDir: new THREE.Vector3(0, 0, 1),
      grenadeCooldownLeft: 0,
      cryoCooldownLeft: 0,
      strikeCooldownLeft: 3.0,
      invulnTimer: 0,
      vampKillCounter: 0,
    };

    this.score = 0;
    this.kills = 0;
    this.runCredits = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.overdriveTimer = 0;
    this.supplyDropTimer = 16;
    this.turretSpawnTimer = 3;
    this.wave = 0;
    this.activeBoss = null;
    this.hitVignetteTimer = 0;
    this.camLookTarget.set(0, 0.6, 0);
    this.camAimOffset.set(0, 0, 0);
    this.input.resetTouchSticks();
    this.state = 'playing';

    this.ui.showScreen('hud');
    this.ui.updateSkillsStrip(this.upgradeLevels);
    this.ui.updateCombo(0);
    this.ui.updateOverdrive(0);
    this._startNextWave();
    this._syncHud();
  }

  continueEndlessAfterVictory() {
    if (this.state !== 'victory') return;
    this.gameMode = 'endless';
    this.state = 'playing';
    this.ui.showScreen('hud');
    this._startNextWave();
    this._syncHud();
  }

  advanceToNextMap() {
    const idx = MAPS.findIndex((m) => m.id === this.selectedMapId);
    const nextMap = MAPS[(idx + 1) % MAPS.length];
    this.selectedMapId = nextMap.id;
    this.ui.syncSelectedMap?.(nextMap.id);
    this.startGame('stage');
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
    this.rebuildMap(this.selectedMapId);
    this._applyMapAtmosphere(this.selectedMapId);
    this._refreshLobbyShowcase();
    this.ui.showScreen('title');
  }

  _clearWorld() {
    for (const z of this.zombies) z.mesh.dispose?.();
    while (this.worldGroup.children.length > 0) {
      this.worldGroup.remove(this.worldGroup.children[0]);
    }
    this.zombies = [];
    this.bullets = [];
    this.enemyProjectiles = [];
    this.hazards = [];
    this.grenades = [];
    this.strikes = [];
    this.turrets = [];
    this.pickups = [];
    this.effects = [];
    this.drones = [];
    this.sawblades = [];

    for (const p of this.particlePool) { p.active = false; p.obj.visible = false; }
    for (const s of this.smokePool) { s.active = false; s.obj.visible = false; }
    for (const sh of this.shellPool) { sh.active = false; sh.obj.visible = false; }
    for (const ft of this.floatPool) { ft.active = false; ft.el.style.display = 'none'; }
    this.vignetteEl.className = '';
  }

  _startNextWave() {
    this.wave += 1;
    if (this.wave > 1) this.resetExplosiveBarrels();

    const map = this._getMap();
    const diff = this._getDifficulty();
    const isFinalStageWave = this.gameMode === 'stage' && this.wave === map.wavesToClear;
    const isBossWave = isFinalStageWave || this.wave % 3 === 0;
    const queue = [];

    const totalBase = Math.round((10 + this.wave * 5) * diff.spawnMult);
    for (let i = 0; i < totalBase; i++) {
      const r = Math.random();
      if (this.wave >= 2 && r < 0.15) queue.push('exploder');
      else if (this.wave >= 2 && r < 0.3) queue.push('spitter');
      else if (this.wave >= 2 && r < 0.5) queue.push('runner');
      else if (this.wave >= 2 && r < 0.6) queue.push('brute');
      else queue.push('walker');
    }
    if (isBossWave) queue.unshift('boss');

    this.waveSpawnQueue = queue;
    this.waveSpawnTimer = 0.35;
    this.waveIntermission = 0;

    const subtitle = isFinalStageWave
      ? `TRÙM CUỐI ${map.shortName.toUpperCase()}!`
      : isBossWave
        ? 'TRÙM ĐỘT BIẾN XUẤT HIỆN!'
        : this.wave === 1
          ? map.shortName.toUpperCase()
          : WAVE_NAMES[(this.wave - 1) % WAVE_NAMES.length];
    const waveLabel = this.gameMode === 'stage' ? `ĐỢT ${this.wave}/${map.wavesToClear}` : `ĐỢT ${this.wave}`;
    this.ui.showWaveBanner(
      isBossWave ? 'CẢNH BÁO NGUY CẤP' : `${map.shortName.toUpperCase()} · ${diff.short.toUpperCase()}`,
      `${waveLabel} — ${subtitle}`
    );
    this.bannerTimer = 2.5;
    sound.playWaveStart(isBossWave);
  }

  _spawnZombie(type) {
    const base = ZOMBIE_STATS[type] || ZOMBIE_STATS.walker;
    const map = this._getMap();
    const diff = this._getDifficulty();
    const mapScale = 1 + (map.level - 1) * 0.16;
    const hpScale = (1 + (this.wave - 1) * 0.19) * mapScale * diff.hpMult;
    const speedScale = (1 + Math.min(0.4, (this.wave - 1) * 0.035)) * diff.speedMult;

    let sx = 0;
    let sz = 0;
    for (let tries = 0; tries < 10; tries++) {
      const side = Math.floor(Math.random() * 4);
      const span = ARENA_HALF - 2.6;
      if (side === 0) { sx = (Math.random() * 2 - 1) * span; sz = -span; }
      else if (side === 1) { sx = (Math.random() * 2 - 1) * span; sz = span; }
      else if (side === 2) { sx = -span; sz = (Math.random() * 2 - 1) * span; }
      else { sx = span; sz = (Math.random() * 2 - 1) * span; }
      if (Math.hypot(sx - this.player.pos.x, sz - this.player.pos.z) > 15) break;
    }

    const mesh = createZombieMesh(type, this.textures.shadowBlobTex, this._getZombieSkin().palette);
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
      dmg: Math.round(base.dmg * (1 + (this.wave - 1) * 0.08) * diff.dmgMult),
      radius: base.radius,
      xp: base.xp,
      score: Math.round(base.score * diff.scoreMult * map.rewardBonus),
      animPhase: Math.random() * 6,
      hitFlash: 0,
      chillTimer: 0,
      burnTimer: 0,
      burnTick: 0,
      burnDmg: 0,
      attackCd: 0.4,
      spitCd: 1.8 + Math.random() * 1.4,
      bossTimer: 3.0,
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

  // === ACTIVE SKILL 1: DASH (with optional Flame Dash!) ===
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
    this.player.dashTimer = 0.22;
    this.player.dashTrailAccum = 0;
    this.player.invulnTimer = Math.max(this.player.invulnTimer, 0.32);
    this.player.dashCooldownLeft = this.stats.dashCooldown;

    sound.playDash();
    this._spawnGlowBurst(this.player.pos.clone().setY(0.9), 0xffb24c, 12, 6, 0.65);

    if (this.stats.flameDashLevel > 0) {
      this._spawnShockwave(this.player.pos, 3.6 + this.stats.flameDashLevel * 0.4, 0xff6224);
      this._detonateAoE(this.player.pos, 3.4, 42 * this.stats.flameDashLevel, 0xff6224, false);
    }
  }

  // === ACTIVE SKILL 2: FRAG GRENADE (with optional Cluster Bomblets!) ===
  tryGrenade() {
    if (this.state !== 'playing' || !this.player) return;
    if (this.player.grenadeCooldownLeft > 0) return;

    const dirX = Math.sin(this.player.aimAngle);
    const dirZ = Math.cos(this.player.aimAngle);
    const targetDist = 10.5;
    const tx = THREE.MathUtils.clamp(this.player.pos.x + dirX * targetDist, -ARENA_HALF + 1.5, ARENA_HALF - 1.5);
    const tz = THREE.MathUtils.clamp(this.player.pos.z + dirZ * targetDist, -ARENA_HALF + 1.5, ARENA_HALF - 1.5);

    this._launchGrenade(
      new THREE.Vector3(this.player.pos.x, 1.4, this.player.pos.z),
      new THREE.Vector3(tx, 0.22, tz),
      this.stats.grenadeRadius,
      this.stats.grenadeDamage,
      0.58,
      this.stats.clusterGrenadeLevel > 0
    );

    this.player.grenadeCooldownLeft = this.stats.grenadeCooldown;
    sound.playDash();
  }

  _launchGrenade(start, target, radius, damage, duration, splitCluster) {
    const mesh = new THREE.Mesh(this.grenadeGeo, this.sharedMats.grenade);
    mesh.position.copy(start);
    this.worldGroup.add(mesh);

    const ringMat = new THREE.MeshBasicMaterial({
      map: this.textures.ringTex,
      color: 0xff4d28,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(this.ringPlaneGeo, ringMat);
    ring.position.set(target.x, 0.08, target.z);
    ring.scale.setScalar(radius);
    this.worldGroup.add(ring);

    this.grenades.push({
      mesh,
      ring,
      ringMat,
      start: start.clone(),
      target: target.clone(),
      radius,
      damage,
      t: 0,
      duration,
      splitCluster,
    });
  }

  // === ACTIVE SKILL 3: CRYO NOVA (Frost Shockwave Freeze!) ===
  tryCryoNova() {
    if (this.state !== 'playing' || !this.player) return;
    if (this.player.cryoCooldownLeft > 0) return;

    const p = this.player;
    const radius = 8.8 + this.stats.frostLevel * 1.1;
    const dmg = 55 + this.stats.frostLevel * 24 + this.wave * 8;
    const freezeDur = 3.4 + this.stats.frostLevel * 0.65;

    p.cryoCooldownLeft = this.stats.cryoCooldown;
    sound.playCryoNova();
    this._triggerShake(0.24, 0.55);
    this._spawnShockwave(p.pos, radius, 0x58ecff);
    this._spawnShockwave(p.pos, radius * 0.65, 0xb8f8ff);
    this._spawnGlowBurst(p.pos.clone().setY(1.0), 0x62f0ff, 26, 11, 0.85);

    for (const z of this.zombies) {
      if (z.hp <= 0) continue;
      const dx = z.pos.x - p.pos.x;
      const dz = z.pos.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d <= radius + z.radius) {
        z.chillTimer = Math.max(z.chillTimer, freezeDur);
        const dir = d > 0.01 ? { x: dx / d, z: dz / d } : { x: 1, z: 0 };
        this._damageZombie(z, dmg, dir, 11, false);
      }
    }
    this._spawnFloatingText(p.pos.clone().setY(2.8), 'XUNG BĂNG!', 'cryo');
  }

  // === ACTIVE SKILL 4: ORBITAL STRIKE (Sky-to-Ground Tactical Laser Ultimate!) ===
  tryOrbitalStrike() {
    if (this.state !== 'playing' || !this.player) return;
    if (this.player.strikeCooldownLeft > 0) return;

    const p = this.player;
    // Smart target: Boss if alive, else densest zombie cluster, else ahead of aim
    let tx = p.pos.x + Math.sin(p.aimAngle) * 9;
    let tz = p.pos.z + Math.cos(p.aimAngle) * 9;

    if (this.activeBoss && this.activeBoss.hp > 0) {
      tx = this.activeBoss.pos.x;
      tz = this.activeBoss.pos.z;
    } else if (this.zombies.length > 0) {
      let bestZ = this.zombies[0];
      let bestCount = -1;
      for (let i = 0; i < Math.min(18, this.zombies.length); i++) {
        const c = this.zombies[i];
        if (c.hp <= 0) continue;
        let near = 0;
        for (const o of this.zombies) {
          if (o.hp > 0 && Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z) < 7) near++;
        }
        if (near > bestCount) { bestCount = near; bestZ = c; }
      }
      tx = bestZ.pos.x;
      tz = bestZ.pos.z;
    }

    tx = THREE.MathUtils.clamp(tx, -ARENA_HALF + 2, ARENA_HALF - 2);
    tz = THREE.MathUtils.clamp(tz, -ARENA_HALF + 2, ARENA_HALF - 2);

    const radius = 7.4;
    const ringMat = new THREE.MeshBasicMaterial({
      map: this.textures.ringTex,
      color: 0xffa832,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(this.ringPlaneGeo, ringMat);
    ring.position.set(tx, 0.1, tz);
    ring.scale.setScalar(radius);
    this.worldGroup.add(ring);

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffd268,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(this.beamGeo, beamMat);
    beam.position.set(tx, 16, tz);
    beam.scale.set(0.3, 1, 0.3);
    this.worldGroup.add(beam);

    this.strikes.push({
      pos: new THREE.Vector3(tx, 0, tz),
      ring,
      ringMat,
      beam,
      beamMat,
      radius,
      t: 0,
      detonated: false,
    });

    p.strikeCooldownLeft = this.stats.strikeCooldown;
    sound.playWaveStart(false);
    this._spawnFloatingText(p.pos.clone().setY(3.0), 'KHÔNG KÍCH!', 'crit');
  }

  _firePlayerWeapon() {
    const p = this.player;
    const s = this.stats;
    sound.playShot(this.selectedClass);

    p.muzzleTimer = 0.055;
    p.recoil = this.selectedClass === 'breacher' ? 0.24 : 0.11;
    p.mesh.muzzleSprite.material.opacity = 1;
    p.mesh.muzzleSprite.material.rotation = Math.random() * Math.PI * 2;
    p.mesh.muzzleLight.intensity = 16;

    const muzzlePos = new THREE.Vector3(0.3, 1.5, 1.55)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), p.aimAngle)
      .add(p.pos);

    // Eject spinning brass shell casing to the right!
    this._spawnShellCasing(muzzlePos, p.aimAngle);

    // Pick tracer material based on elemental upgrade
    const bMat =
      s.frostLevel > 0
        ? this.sharedMats.bulletFrost
        : s.burnLevel > 0
          ? this.sharedMats.bulletFire
          : this.selectedClass === 'breacher'
            ? this.sharedMats.bulletOrange
            : this.sharedMats.bulletAmber;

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
      const bMesh = new THREE.Mesh(this.tracerGeo, bMat);
      bMesh.position.copy(muzzlePos);
      bMesh.rotation.y = ang;
      this.worldGroup.add(bMesh);

      this.bullets.push({
        mesh: bMesh,
        pos: muzzlePos.clone(),
        vx: Math.sin(ang) * s.bulletSpeed,
        vz: Math.cos(ang) * s.bulletSpeed,
        dmg: s.damage,
        knockback: s.knockback,
        pierceLeft: s.pierce,
        ricochetLeft: s.ricochet,
        explosiveLevel: s.explosiveLevel,
        lightningLevel: s.lightningLevel,
        frostLevel: s.frostLevel,
        burnLevel: s.burnLevel,
        hitSet: new Set(),
        life: 0.92,
      });
    }
  }

  _damageZombie(z, rawDmg, hitDir, knockback = 2, allowCrit = true) {
    if (z.hp <= 0) return;

    let dmg = rawDmg;
    let isCrit = false;
    if (allowCrit && Math.random() < this.stats.critChance) {
      dmg *= 2.2;
      isCrit = true;
    }
    dmg = Math.round(dmg);
    z.hp -= dmg;
    z.hitFlash = 0.11;

    if (hitDir) {
      const kbFactor = z.type === 'boss' ? 0.1 : z.type === 'brute' ? 0.32 : 1.0;
      z.vel.x += hitDir.x * knockback * kbFactor;
      z.vel.z += hitDir.z * knockback * kbFactor;
    }

    // Update overhead mini HP bar for non-boss wounded zombies
    if (z.type !== 'boss' && z.hp > 0) {
      z.mesh.hpGroup.visible = true;
      const ratio = Math.max(0.02, z.hp / z.maxHp);
      z.mesh.hpFill.scale.x = ratio;
      z.mesh.hpFill.position.x = -(1 - ratio) * 0.52;
    }

    sound.playHit(isCrit);
    this._spawnFloatingText(
      z.pos.clone().setY(z.type === 'boss' ? 4.4 : 2.5),
      isCrit ? `${dmg}!` : `${dmg}`,
      isCrit ? 'crit' : ''
    );
    this._spawnGlowBurst(
      z.pos.clone().setY(1.3),
      z.type === 'spitter' ? 0x45ff82 : z.type === 'exploder' ? 0xff8c28 : 0xd92e2e,
      isCrit ? 7 : 3,
      5.5,
      isCrit ? 0.55 : 0.38
    );

    if (z.type === 'boss') this.ui.updateBossBar(z);
    if (z.hp <= 0) this._killZombie(z);
  }

  _killZombie(z) {
    this.worldGroup.remove(z.mesh.root);
    z.mesh.dispose?.();

    this.kills += 1;
    this.combo += 1;
    this.comboTimer = 3.3;
    const mult = Math.min(2.5, 1 + Math.floor(this.combo / 5) * 0.25);
    const greedMult = 1 + ((this.saveData.armory?.greed || 0) * 0.15);
    this.score += Math.round(z.score * mult * greedMult);
    const baseCoin = z.type === 'boss' ? 95 : z.type === 'brute' ? 14 : z.type === 'exploder' || z.type === 'spitter' ? 7 : 4;
    this.runCredits += Math.max(1, Math.round(baseCoin * greedMult * this._getDifficulty().scoreMult));
    this.ui.updateCombo(this.combo);

    // Kills charge Orbital Strike faster!
    if (this.player) {
      this.player.strikeCooldownLeft = Math.max(0, this.player.strikeCooldownLeft - 0.45);
      // Vampiric heal
      if (this.stats.vampLevel > 0) {
        this.player.vampKillCounter += 1;
        if (this.player.vampKillCounter >= 8) {
          this.player.vampKillCounter = 0;
          const heal = 4 + this.stats.vampLevel * 3;
          this.player.hp = Math.min(this.stats.maxHp, this.player.hp + heal);
          this._spawnFloatingText(this.player.pos.clone().setY(2.6), `+${heal} HP`, 'heal');
        }
      }
    }

    const isBoss = z.type === 'boss';
    sound.playZombieDeath(isBoss);
    this._spawnGlowBurst(
      z.pos.clone().setY(1.2),
      isBoss ? 0xff6228 : z.type === 'spitter' ? 0x45ff82 : 0xd42828,
      isBoss ? 30 : 10,
      isBoss ? 11 : 6.5,
      isBoss ? 0.95 : 0.52
    );
    this._spawnSmokeBurst(z.pos.clone().setY(1.0), isBoss ? 8 : 2, isBoss ? 1.5 : 0.7);

    // Exploder zombie chain-explodes on death (hurts nearby zombies too!)
    if (z.type === 'exploder') {
      this._detonateAoE(z.pos, 4.4, 85 + this.wave * 10, 0xff6e24, true);
    }

    if (isBoss) {
      this.activeBoss = null;
      this.ui.updateBossBar(null);
      this._triggerShake(0.5, 0.95);
      this._spawnShockwave(z.pos, 8.5, 0xff5a28);
      for (let i = 0; i < 6; i++) {
        const off = new THREE.Vector3((Math.random() - 0.5) * 3.5, 0, (Math.random() - 0.5) * 3.5);
        this._spawnPickup('xp_big', z.pos.clone().add(off), Math.round(z.xp / 6));
      }
      this._spawnPickup('medkit', z.pos.clone(), 50);
    } else {
      this._spawnPickup(z.type === 'brute' ? 'xp_big' : 'xp', z.pos.clone(), z.xp);
      if (Math.random() < (this.player.hp < this.stats.maxHp * 0.55 ? 0.14 : 0.06)) {
        this._spawnPickup('medkit', z.pos.clone().add(new THREE.Vector3(0.5, 0, 0.4)), 32);
      }
    }
  }

  _spawnPickup(kind, pos, value) {
    const mesh = createPickupMesh(kind);
    mesh.position.set(pos.x, 0.65, pos.z);
    this.worldGroup.add(mesh);
    this.pickups.push({
      kind,
      mesh,
      pos: new THREE.Vector3(pos.x, 0.65, pos.z),
      value,
      life: kind === 'supply' ? 28 : 24,
      bobSeed: Math.random() * 6,
    });
  }

  _spawnSupplyDrop() {
    const x = (Math.random() - 0.5) * 38;
    const z = (Math.random() - 0.5) * 38;
    const pos = new THREE.Vector3(x, 0.6, z);
    this._resolveObstacles(pos, 1.2);
    this._spawnPickup('supply', pos, 0);
    this._spawnShockwave(pos, 4.2, 0xffd24c);
    this._spawnFloatingText(pos.clone().setY(3.0), 'TIẾP TẾ RƠI!', 'crit');
  }

  _deployTurret() {
    const p = this.player;
    const pos = new THREE.Vector3(
      p.pos.x + (Math.random() - 0.5) * 4,
      0,
      p.pos.z + (Math.random() - 0.5) * 4
    );
    this._resolveObstacles(pos, 1.0);
    const tMesh = createTurretMesh(this.textures.shadowBlobTex);
    tMesh.root.position.copy(pos);
    this.worldGroup.add(tMesh.root);

    this.turrets.push({
      mesh: tMesh,
      pos,
      fireCd: 0.2,
      life: 14 + this.stats.turretLevel * 2.5,
    });
    this._spawnShockwave(pos, 3.0, 0x45f2ff);
    this._spawnFloatingText(pos.clone().setY(2.2), 'THÁP PHÁO!', 'cryo');
  }

  // === POOLED VFX HELPERS (ZERO GC!) ===
  _spawnGlowBurst(origin, colorHex, count = 8, speed = 6, scale = 0.55) {
    let spawned = 0;
    for (let i = 0; i < this.particlePool.length && spawned < count; i++) {
      const pt = this.particlePool[i];
      if (pt.active) continue;
      pt.active = true;
      pt.obj.visible = true;
      pt.obj.position.copy(origin);
      pt.mat.color.setHex(colorHex);
      pt.mat.opacity = 1;
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.85);
      pt.vx = Math.cos(ang) * spd;
      pt.vy = 1.8 + Math.random() * 4.5;
      pt.vz = Math.sin(ang) * spd;
      pt.gravity = 11;
      pt.maxLife = 0.24 + Math.random() * 0.26;
      pt.life = pt.maxLife;
      pt.startScale = scale * (0.7 + Math.random() * 0.6);
      pt.endScale = 0.05;
      pt.obj.scale.setScalar(pt.startScale);
      spawned++;
    }
  }

  _spawnSmokeBurst(origin, count = 4, scale = 1.1) {
    let spawned = 0;
    for (let i = 0; i < this.smokePool.length && spawned < count; i++) {
      const sm = this.smokePool[i];
      if (sm.active) continue;
      sm.active = true;
      sm.obj.visible = true;
      sm.obj.position.set(
        origin.x + (Math.random() - 0.5) * 1.2,
        origin.y + Math.random() * 0.6,
        origin.z + (Math.random() - 0.5) * 1.2
      );
      sm.mat.opacity = 0.62;
      sm.vx = (Math.random() - 0.5) * 2.4;
      sm.vy = 1.8 + Math.random() * 2.2;
      sm.vz = (Math.random() - 0.5) * 2.4;
      sm.maxLife = 0.55 + Math.random() * 0.35;
      sm.life = sm.maxLife;
      sm.startScale = scale * 0.7;
      sm.endScale = scale * 2.4;
      sm.obj.scale.setScalar(sm.startScale);
      spawned++;
    }
  }

  _spawnShellCasing(origin, aimAngle) {
    for (let i = 0; i < this.shellPool.length; i++) {
      const sh = this.shellPool[i];
      if (sh.active) continue;
      sh.active = true;
      sh.obj.visible = true;
      sh.obj.position.copy(origin);
      const rightAng = aimAngle - Math.PI / 2 + (Math.random() - 0.5) * 0.5;
      const spd = 2.6 + Math.random() * 2.0;
      sh.vx = Math.sin(rightAng) * spd;
      sh.vy = 2.4 + Math.random() * 1.8;
      sh.vz = Math.cos(rightAng) * spd;
      sh.life = 0.42;
      break;
    }
  }

  _spawnShockwave(pos, maxRadius, colorHex) {
    const mat = new THREE.MeshBasicMaterial({
      map: this.textures.ringTex,
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(this.ringPlaneGeo, mat);
    ring.position.set(pos.x, 0.14, pos.z);
    ring.scale.setScalar(0.5);
    this.worldGroup.add(ring);
    this.effects.push({
      kind: 'ring',
      mesh: ring,
      mat,
      t: 0,
      duration: 0.36,
      maxRadius,
    });
  }

  _spawnLightningArc(fromPos, toPos) {
    const pts = [];
    const segs = 5;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = new THREE.Vector3().lerpVectors(fromPos, toPos, t);
      p.y = 1.3;
      if (i > 0 && i < segs) {
        p.x += (Math.random() - 0.5) * 0.85;
        p.z += (Math.random() - 0.5) * 0.85;
      }
      pts.push(p);
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: 0x7ef6ff, transparent: true, opacity: 1 });
    const line = new THREE.Line(geo, mat);
    this.worldGroup.add(line);
    this.effects.push({ kind: 'line', mesh: line, mat, t: 0, duration: 0.16 });
  }

  _spawnFloatingText(worldPos, text, cls = '') {
    for (let i = 0; i < this.floatPool.length; i++) {
      const ft = this.floatPool[i];
      if (ft.active) continue;
      ft.active = true;
      ft.worldPos.copy(worldPos);
      ft.t = 0;
      ft.duration = cls === 'crit' || cls === 'cryo' ? 0.78 : 0.62;
      ft.el.textContent = text;
      ft.el.className = `float-dmg ${cls}`.trim();
      ft.el.style.display = 'block';
      ft.el.style.opacity = '1';
      break;
    }
  }

  _triggerShake(duration, intensity) {
    this.shakeTime = Math.max(this.shakeTime, duration);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  _damagePlayer(amount) {
    const p = this.player;
    if (p.invulnTimer > 0 || this.state !== 'playing') return;

    // Energy Shield absorbs damage first!
    if (p.shield > 0) {
      p.shield = Math.max(0, p.shield - amount);
      p.shieldRegenDelay = 5.0;
      p.invulnTimer = 0.45;
      sound.playPlayerHurt(true);
      this._spawnGlowBurst(p.pos.clone().setY(1.3), 0x58ecff, 12, 6, 0.55);
      if (p.shield <= 0) {
        // Shield break shockwave pushes nearby zombies away!
        this._spawnShockwave(p.pos, 5.5, 0x58ecff);
        this._detonateAoE(p.pos, 5.0, 55, 0x58ecff, false);
        this._spawnFloatingText(p.pos.clone().setY(2.6), 'VỠ KHIÊN!', 'cryo');
      }
      return;
    }

    p.hp = Math.max(0, p.hp - amount);
    p.shieldRegenDelay = 5.5;
    p.invulnTimer = 0.58;
    this.hitVignetteTimer = 0.26;
    this._triggerShake(0.24, 0.6);
    sound.playPlayerHurt(false);
    this._spawnFloatingText(p.pos.clone().setY(2.5), `-${amount}`, 'player-hit');

    if (p.hp <= 0) this._gameOver();
  }

  _gainXp(amount) {
    const p = this.player;
    p.xp += amount;
    if (p.xp >= p.xpNeeded) {
      p.xp -= p.xpNeeded;
      p.level += 1;
      p.xpNeeded = Math.round(p.xpNeeded * 1.26 + 26);
      this._openLevelUp();
    }
  }

  _openLevelUp() {
    const choices = pickRandomUpgrades(this.upgradeLevels, 3);
    if (choices.length === 0) {
      this.player.hp = Math.min(this.stats.maxHp, this.player.hp + 35);
      this.score += 250;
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
    this._spawnShockwave(this.player.pos, 5.8, 0xf7d052);
    this._syncHud();
  }

  _syncOrbitals() {
    while (this.drones.length < this.stats.droneCount) {
      const m = createDroneMesh();
      this.worldGroup.add(m);
      this.drones.push({ mesh: m, fireCd: 0.3 });
    }
    while (this.sawblades.length < this.stats.sawbladeCount) {
      const m = createSawbladeMesh();
      this.worldGroup.add(m);
      this.sawblades.push({ mesh: m });
    }
  }

  _stageCleared() {
    this.state = 'victory';
    this.input.resetTouchSticks();
    const map = this._getMap();
    const diff = this._getDifficulty();
    const clearBonus = Math.round(120 * map.rewardBonus * diff.scoreMult);
    this.runCredits += clearBonus;
    this.score += Math.round(800 * map.rewardBonus * diff.scoreMult);
    const isNewRecord = this._persistSave(true);
    sound.playLevelUp();
    this.ui.showVictory({
      mapName: map.name,
      diffName: diff.short,
      wave: this.wave,
      kills: this.kills,
      score: this.score,
      credits: this.runCredits,
      isNewRecord,
    });
  }

  _gameOver() {
    this.state = 'gameover';
    this.input.resetTouchSticks();
    const isNewRecord = this._persistSave(false);
    this.ui.showGameOver({
      wave: this.wave,
      kills: this.kills,
      score: this.score,
      level: this.player.level,
      credits: this.runCredits,
      isNewRecord,
    });
  }

  _resolveObstacles(pos, radius) {
    const limit = ARENA_HALF - radius;
    pos.x = THREE.MathUtils.clamp(pos.x, -limit, limit);
    pos.z = THREE.MathUtils.clamp(pos.z, -limit, limit);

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

  _detonateAoE(pos, radius, damage, colorHex = 0xff6b26, bigVfx = true) {
    sound.playExplosion(radius > 4.5 ? 1.2 : 0.72);
    this._spawnShockwave(pos, radius, colorHex);
    this._spawnGlowBurst(pos.clone().setY(0.9), colorHex, bigVfx ? 24 : 10, bigVfx ? 11 : 6, bigVfx ? 0.95 : 0.55);
    if (bigVfx) {
      this._spawnSmokeBurst(pos.clone().setY(0.8), 6, 1.35);
      this._triggerShake(0.32, Math.min(1.0, radius * 0.13));
    }

    // Chain-detonate nearby red fuel barrels!
    for (const barrel of this.explosiveBarrels) {
      if (!barrel.alive) continue;
      if (Math.hypot(barrel.pos.x - pos.x, barrel.pos.z - pos.z) <= radius + 0.8) {
        barrel.alive = false;
        barrel.mesh.visible = false;
        this._detonateAoE(barrel.pos, 6.8, 220 + this.wave * 20, 0xff5a18, true);
      }
    }

    for (const z of this.zombies) {
      if (z.hp <= 0) continue;
      const dx = z.pos.x - pos.x;
      const dz = z.pos.z - pos.z;
      const d = Math.hypot(dx, dz);
      if (d <= radius + z.radius) {
        const falloff = 1 - Math.min(0.42, (d / (radius + z.radius)) * 0.42);
        const dir = d > 0.01 ? { x: dx / d, z: dz / d } : { x: 1, z: 0 };
        this._damageZombie(z, damage * falloff, dir, bigVfx ? 11 : 5, false);
      }
    }
  }

  _spawnGroundHazard(kind, pos, radius, duration) {
    if (this.hazards.length > 14) return;
    const isFire = kind === 'fire';
    const mat = new THREE.MeshBasicMaterial({
      color: isFire ? 0xff5e1a : 0x38e868,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: isFire ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const mesh = new THREE.Mesh(this.poolDiscGeo, mat);
    mesh.position.set(pos.x, 0.06, pos.z);
    mesh.scale.setScalar(radius);
    this.worldGroup.add(mesh);
    this.hazards.push({
      kind,
      mesh,
      mat,
      pos: new THREE.Vector3(pos.x, 0, pos.z),
      radius,
      life: duration,
      tick: 0,
    });
  }

  _updatePlaying(dt) {
    const p = this.player;
    const s = this.stats;

    // Cooldowns & timers
    const overdriveFactor = this.overdriveTimer > 0 ? 1.6 : 1.0;
    if (this.overdriveTimer > 0) {
      this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);
      this.ui.updateOverdrive(this.overdriveTimer);
    }

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.ui.updateCombo(0);
      }
    }

    // Energy Shield Regeneration
    if (s.maxShield > 0) {
      if (p.shieldRegenDelay > 0) p.shieldRegenDelay -= dt;
      else if (p.shield < s.maxShield) {
        p.shield = Math.min(s.maxShield, p.shield + dt * 10);
      }
      p.mesh.shieldMesh.visible = p.shield > 0.5;
      if (p.mesh.shieldMesh.visible) {
        p.mesh.shieldMesh.rotation.y += dt * 1.2;
      }
    }

    p.fireTimer = Math.max(0, p.fireTimer - dt);
    p.dashCooldownLeft = Math.max(0, p.dashCooldownLeft - dt);
    p.grenadeCooldownLeft = Math.max(0, p.grenadeCooldownLeft - dt);
    p.cryoCooldownLeft = Math.max(0, p.cryoCooldownLeft - dt);
    p.strikeCooldownLeft = Math.max(0, p.strikeCooldownLeft - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);

    // Weapon recoil recovery
    p.recoil = Math.max(0, p.recoil - dt * 2.2);
    p.mesh.weapon.position.z = p.mesh.baseWeaponZ - p.recoil;

    if (p.muzzleTimer > 0) {
      p.muzzleTimer -= dt;
      if (p.muzzleTimer <= 0) {
        p.mesh.muzzleSprite.material.opacity = 0;
        p.mesh.muzzleLight.intensity = 0;
      }
    }

    // Smooth Exponential Movement Physics (ZERO stutter or rigid snap!)
    const inp = this.input.sample(p.pos);
    const moveMag = Math.hypot(inp.moveX, inp.moveZ);
    const maxSpeed = s.speed * (this.overdriveTimer > 0 ? 1.24 : 1.0);

    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.velX = p.dashDir.x * s.speed * 3.0;
      p.velZ = p.dashDir.z * s.speed * 3.0;
      p.dashTrailAccum += dt;
      if (p.dashTrailAccum > 0.045) {
        p.dashTrailAccum = 0;
        this._spawnGlowBurst(p.pos.clone().setY(1.0), this.stats.flameDashLevel > 0 ? 0xff5a18 : 0xffb852, 2, 2, 0.55);
        if (this.stats.flameDashLevel > 0) {
          this._spawnGroundHazard('fire', p.pos, 1.85, 3.0);
        }
      }
    } else {
      let targetVx = 0;
      let targetVz = 0;
      if (moveMag > 0.04) {
        const clamped = Math.min(1, moveMag);
        targetVx = (inp.moveX / moveMag) * maxSpeed * clamped;
        targetVz = (inp.moveZ / moveMag) * maxSpeed * clamped;
      }
      const accel = 1 - Math.exp(-18 * dt);
      p.velX += (targetVx - p.velX) * accel;
      p.velZ += (targetVz - p.velZ) * accel;
    }

    p.pos.x += p.velX * dt;
    p.pos.z += p.velZ * dt;
    this._resolveObstacles(p.pos, p.radius);
    p.mesh.root.position.copy(p.pos);

    // Smooth Leg Rotation, Walk Bob & Heroic Lean
    const actualSpeed = Math.hypot(p.velX, p.velZ);
    if (actualSpeed > 0.4) {
      const targetLegAngle = Math.atan2(p.velX, p.velZ);
      p.legAngle = lerpAngle(p.legAngle, targetLegAngle, 1 - Math.exp(-18 * dt));
      p.walkPhase += dt * (1.45 * actualSpeed);
    }
    p.mesh.legs.rotation.y = p.legAngle;
    const stride = actualSpeed > 0.4 ? Math.sin(p.walkPhase) * 0.62 : 0;
    p.mesh.leftLeg.rotation.x = stride;
    p.mesh.rightLeg.rotation.x = -stride;
    // Subtle heroic running bob
    p.mesh.charRoot.position.y = actualSpeed > 0.4 ? Math.abs(Math.sin(p.walkPhase)) * 0.12 : Math.sin(this.time * 3) * 0.03;

    // Smooth Aiming (with gentle mobile aim assist)
    let targetAim = Math.atan2(inp.aimX, inp.aimZ);
    if (this.aimAssist && inp.touchAiming && this.zombies.length > 0) {
      let bestAng = null;
      let bestScore = Infinity;
      for (const z of this.zombies) {
        if (z.hp <= 0) continue;
        const dx = z.pos.x - p.pos.x;
        const dz = z.pos.z - p.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 24) continue;
        const zAng = Math.atan2(dx, dz);
        const diff = Math.abs(Math.atan2(Math.sin(zAng - targetAim), Math.cos(zAng - targetAim)));
        if (diff < 0.3 && d + diff * 18 < bestScore) {
          bestScore = d + diff * 18;
          bestAng = zAng;
        }
      }
      if (bestAng !== null) {
        targetAim = lerpAngle(targetAim, bestAng, 0.58);
      }
    }
    p.aimAngle = lerpAngle(p.aimAngle, targetAim, 1 - Math.exp(-26 * dt));
    p.mesh.upper.rotation.y = p.aimAngle;
    p.mesh.groundRing.material.opacity = p.invulnTimer > 0 ? 0.2 + Math.abs(Math.sin(this.time * 28)) * 0.65 : 0.52;

    // Firing
    if (inp.firing && p.fireTimer <= 0) {
      this._firePlayerWeapon();
      p.fireTimer = 1 / (s.fireRate * overdriveFactor);
    }

    // Periodic Supply Airdrops
    this.supplyDropTimer -= dt;
    if (this.supplyDropTimer <= 0) {
      this.supplyDropTimer = 22 + Math.random() * 8;
      this._spawnSupplyDrop();
    }

    // Periodic Auto-Turret Deployment
    if (s.turretLevel > 0) {
      this.turretSpawnTimer -= dt;
      if (this.turretSpawnTimer <= 0 && this.turrets.length < s.turretLevel + 1) {
        this.turretSpawnTimer = Math.max(9, 15 - s.turretLevel * 2);
        this._deployTurret();
      }
    }

    // Wave Spawner
    if (this.waveSpawnQueue.length > 0) {
      this.waveSpawnTimer -= dt;
      const maxActive = Math.min(44, 16 + this.wave * 3);
      if (this.waveSpawnTimer <= 0 && this.zombies.length < maxActive) {
        this._spawnZombie(this.waveSpawnQueue.shift());
        this.waveSpawnTimer = Math.max(0.24, 0.9 - this.wave * 0.055);
      }
    } else if (this.zombies.length === 0) {
      this.waveIntermission += dt;
      if (this.waveIntermission >= 1.5) {
        const map = this._getMap();
        if (this.gameMode === 'stage' && this.wave >= map.wavesToClear) {
          this._stageCleared();
        } else {
          this._startNextWave();
        }
      }
    }

    // Update Auto-Sentry Turrets
    for (let i = this.turrets.length - 1; i >= 0; i--) {
      const tr = this.turrets[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.worldGroup.remove(tr.mesh.root);
        this.turrets.splice(i, 1);
        continue;
      }
      tr.fireCd -= dt;
      if (tr.fireCd <= 0 && this.zombies.length > 0) {
        let nearest = null;
        let minD = 18;
        for (const z of this.zombies) {
          if (z.hp <= 0) continue;
          const d = Math.hypot(z.pos.x - tr.pos.x, z.pos.z - tr.pos.z);
          if (d < minD) { minD = d; nearest = z; }
        }
        if (nearest) {
          const ang = Math.atan2(nearest.pos.x - tr.pos.x, nearest.pos.z - tr.pos.z);
          tr.mesh.head.rotation.y = ang;
          tr.fireCd = Math.max(0.18, 0.36 - s.turretLevel * 0.06);
          const bMesh = new THREE.Mesh(this.tracerGeo, this.sharedMats.bulletTurret);
          bMesh.position.set(tr.pos.x, 1.0, tr.pos.z);
          bMesh.rotation.y = ang;
          this.worldGroup.add(bMesh);
          this.bullets.push({
            mesh: bMesh,
            pos: new THREE.Vector3(tr.pos.x, 1.0, tr.pos.z),
            vx: Math.sin(ang) * 48,
            vz: Math.cos(ang) * 48,
            dmg: Math.round(s.damage * 0.7),
            knockback: 2.2,
            pierceLeft: 0,
            ricochetLeft: 0,
            explosiveLevel: 0,
            lightningLevel: 0,
            frostLevel: 0,
            burnLevel: 0,
            hitSet: new Set(),
            life: 0.72,
          });
          sound.playDroneShot();
        }
      }
    }

    // Update Orbital Drones
    const droneCount = this.drones.length;
    for (let i = 0; i < droneCount; i++) {
      const dr = this.drones[i];
      const ang = this.time * 2.2 + (i / droneCount) * Math.PI * 2;
      const tx = p.pos.x + Math.cos(ang) * 2.6;
      const tz = p.pos.z + Math.sin(ang) * 2.6;
      dr.mesh.position.set(tx, 2.5 + Math.sin(this.time * 5 + i) * 0.18, tz);
      dr.mesh.rotation.y += dt * 3;
      dr.fireCd -= dt;
      if (dr.fireCd <= 0 && this.zombies.length > 0) {
        let nearest = null;
        let minD = 18;
        for (const z of this.zombies) {
          if (z.hp <= 0) continue;
          const d = Math.hypot(z.pos.x - tx, z.pos.z - tz);
          if (d < minD) { minD = d; nearest = z; }
        }
        if (nearest) {
          dr.fireCd = 0.62;
          const bAng = Math.atan2(nearest.pos.x - tx, nearest.pos.z - tz);
          const bMesh = new THREE.Mesh(this.tracerGeo, this.sharedMats.bulletDrone);
          bMesh.position.set(tx, 1.5, tz);
          bMesh.rotation.y = bAng;
          this.worldGroup.add(bMesh);
          this.bullets.push({
            mesh: bMesh,
            pos: new THREE.Vector3(tx, 1.5, tz),
            vx: Math.sin(bAng) * 45,
            vz: Math.cos(bAng) * 45,
            dmg: Math.round(s.damage * 0.78),
            knockback: 2.0,
            pierceLeft: 0,
            ricochetLeft: 0,
            explosiveLevel: 0,
            lightningLevel: 0,
            frostLevel: 0,
            burnLevel: 0,
            hitSet: new Set(),
            life: 0.75,
          });
          sound.playDroneShot();
        }
      }
    }

    // Update Orbiting Plasma Sawblades
    const sawCount = this.sawblades.length;
    for (let i = 0; i < sawCount; i++) {
      const sb = this.sawblades[i];
      const ang = this.time * 4.8 + (i / sawCount) * Math.PI * 2;
      const sx = p.pos.x + Math.cos(ang) * 3.1;
      const sz = p.pos.z + Math.sin(ang) * 3.1;
      sb.mesh.position.set(sx, 1.05, sz);
      sb.mesh.rotation.y += dt * 18;

      for (const z of this.zombies) {
        if (z.hp <= 0 || z.sawCooldown > 0) continue;
        const d = Math.hypot(z.pos.x - sx, z.pos.z - sz);
        if (d < z.radius + 0.85) {
          z.sawCooldown = 0.32;
          const dir = { x: (z.pos.x - p.pos.x) / (d || 1), z: (z.pos.z - p.pos.z) / (d || 1) };
          this._damageZombie(z, Math.round(s.damage * 1.2), dir, 6.5, false);
        }
      }
    }

    // Update Player Bullets (including Barrel hits, Frost, Burn, Ricochet, Pierce, Explosive, Lightning!)
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life -= dt;
      b.pos.x += b.vx * dt;
      b.pos.z += b.vz * dt;
      b.mesh.position.copy(b.pos);

      let remove = b.life <= 0 || this._pointHitsWall(b.pos.x, b.pos.z);
      if (remove && b.life > 0) {
        this._spawnGlowBurst(b.pos, 0xffd27a, 3, 4, 0.35);
      }

      // Check interactive Red Fuel Barrels!
      if (!remove) {
        for (const barrel of this.explosiveBarrels) {
          if (!barrel.alive) continue;
          const dx = barrel.pos.x - b.pos.x;
          const dz = barrel.pos.z - b.pos.z;
          if (dx * dx + dz * dz < (barrel.radius + 0.45) ** 2) {
            barrel.hp -= b.dmg;
            this._spawnGlowBurst(b.pos, 0xff9228, 4, 5, 0.4);
            remove = true;
            if (barrel.hp <= 0) {
              barrel.alive = false;
              barrel.mesh.visible = false;
              this._detonateAoE(barrel.pos, 6.8, 220 + this.wave * 22, 0xff5a18, true);
              this._spawnFloatingText(barrel.pos.clone().setY(2.6), 'NỔ THÙNG XĂNG!', 'crit');
            }
            break;
          }
        }
      }

      // Check Zombies
      if (!remove) {
        for (const z of this.zombies) {
          if (z.hp <= 0 || b.hitSet.has(z)) continue;
          const dx = z.pos.x - b.pos.x;
          const dz = z.pos.z - b.pos.z;
          const hitR = z.radius + 0.42;
          if (dx * dx + dz * dz <= hitR * hitR) {
            b.hitSet.add(z);
            const sp = Math.hypot(b.vx, b.vz) || 1;
            const dir = { x: b.vx / sp, z: b.vz / sp };
            this._damageZombie(z, b.dmg, dir, b.knockback, true);

            if (b.frostLevel > 0) {
              z.chillTimer = Math.max(z.chillTimer, 2.2 + b.frostLevel * 0.5);
            }
            if (b.burnLevel > 0) {
              z.burnTimer = Math.max(z.burnTimer, 3.0);
              z.burnDmg = Math.max(z.burnDmg, 10 + b.burnLevel * 9);
            }
            if (b.explosiveLevel > 0) {
              this._detonateAoE(
                b.pos,
                2.3 + b.explosiveLevel * 0.6,
                b.dmg * (0.48 + b.explosiveLevel * 0.16),
                0xff7b29,
                false
              );
            }
            if (b.lightningLevel > 0 && Math.random() < 0.25 + b.lightningLevel * 0.14) {
              this._triggerChainLightning(z, b.dmg * (0.58 + b.lightningLevel * 0.15), 1 + b.lightningLevel);
            }

            // Ricochet bounce to next nearest unhit zombie!
            if (b.ricochetLeft > 0) {
              let nextZ = null;
              let minD = 12;
              for (const cand of this.zombies) {
                if (cand.hp <= 0 || b.hitSet.has(cand)) continue;
                const d = Math.hypot(cand.pos.x - z.pos.x, cand.pos.z - z.pos.z);
                if (d < minD) { minD = d; nextZ = cand; }
              }
              if (nextZ) {
                b.ricochetLeft -= 1;
                const nAng = Math.atan2(nextZ.pos.x - b.pos.x, nextZ.pos.z - b.pos.z);
                b.vx = Math.sin(nAng) * sp;
                b.vz = Math.cos(nAng) * sp;
                b.mesh.rotation.y = nAng;
                break;
              }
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

    // Update Grenades (including Cluster Bomblets!)
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.t += dt / g.duration;
      if (g.t >= 1) {
        this._detonateAoE(g.target, g.radius, g.damage, 0xff6a24, true);
        if (g.splitCluster) {
          for (let k = 0; k < 3; k++) {
            const ang = (k / 3) * Math.PI * 2 + Math.random() * 0.5;
            const ct = new THREE.Vector3(
              THREE.MathUtils.clamp(g.target.x + Math.cos(ang) * 3.4, -ARENA_HALF + 1.5, ARENA_HALF - 1.5),
              0.2,
              THREE.MathUtils.clamp(g.target.z + Math.sin(ang) * 3.4, -ARENA_HALF + 1.5, ARENA_HALF - 1.5)
            );
            this._launchGrenade(g.target.clone().setY(0.8), ct, g.radius * 0.62, g.damage * 0.52, 0.36, false);
          }
        }
        this.worldGroup.remove(g.mesh);
        this.worldGroup.remove(g.ring);
        g.ringMat.dispose();
        this.grenades.splice(i, 1);
      } else {
        g.mesh.position.lerpVectors(g.start, g.target, g.t);
        g.mesh.position.y += Math.sin(g.t * Math.PI) * 4.2;
        g.mesh.rotation.x += dt * 12;
        g.ringMat.opacity = 0.35 + Math.sin(g.t * 24) * 0.3;
      }
    }

    // Update Orbital Strikes
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const st = this.strikes[i];
      st.t += dt;
      if (st.t < 0.48) {
        // Targeting telegraph pulse
        st.ringMat.opacity = 0.45 + Math.sin(st.t * 36) * 0.45;
      } else if (!st.detonated) {
        st.detonated = true;
        st.beamMat.opacity = 0.95;
        st.beam.scale.set(2.4, 1, 2.4);
        sound.playOrbitalStrike();
        this._detonateAoE(st.pos, st.radius, 340 + this.wave * 45, 0xffae34, true);
        this._spawnShockwave(st.pos, st.radius * 1.25, 0xfff0a8);
      } else if (st.t < 1.15) {
        const fade = 1 - (st.t - 0.48) / 0.67;
        st.beamMat.opacity = fade * 0.9;
        st.beam.scale.set(2.4 * fade + 0.2, 1, 2.4 * fade + 0.2);
        st.ringMat.opacity = fade * 0.6;
      } else {
        this.worldGroup.remove(st.ring);
        this.worldGroup.remove(st.beam);
        st.ringMat.dispose();
        st.beamMat.dispose();
        this.strikes.splice(i, 1);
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

      // Status effects: Frost & Burn
      let speedMult = 1.0;
      if (z.chillTimer > 0) {
        z.chillTimer -= dt;
        speedMult = z.type === 'boss' ? 0.68 : 0.42;
      }
      if (z.burnTimer > 0) {
        z.burnTimer -= dt;
        z.burnTick += dt;
        if (z.burnTick >= 0.45) {
          z.burnTick = 0;
          this._spawnGlowBurst(z.pos.clone().setY(1.4), 0xff621a, 2, 2.5, 0.45);
          this._damageZombie(z, z.burnDmg, null, 0, false);
          if (z.hp <= 0) { this.zombies.splice(i, 1); continue; }
        }
      }

      // Dynamic material visual feedback (Hit flash > Chill cyan > Burn orange)
      if (z.hitFlash > 0) {
        z.hitFlash -= dt;
        for (const m of z.mesh.flashMats) m.emissive.setHex(0x883226);
      } else if (z.chillTimer > 0) {
        for (const m of z.mesh.flashMats) m.emissive.setHex(0x165a78);
      } else if (z.burnTimer > 0) {
        for (const m of z.mesh.flashMats) m.emissive.setHex(0x6e2408);
      } else {
        for (const m of z.mesh.flashMats) m.emissive.setHex(0x000000);
      }

      // Exploder pulsing belly glow
      if (z.type === 'exploder' && z.mesh.pulseMat) {
        const pulse = Math.sin(this.time * 14 + z.animPhase) > 0;
        z.mesh.pulseMat.color.setHex(pulse ? 0xffc838 : 0xff4e16);
      }

      // Keep floating HP bar facing camera
      if (z.mesh.hpGroup.visible) {
        z.mesh.hpGroup.quaternion.copy(this.camera.quaternion);
      }

      const toPx = p.pos.x - z.pos.x;
      const toPz = p.pos.z - z.pos.z;
      const distP = Math.hypot(toPx, toPz) || 0.001;
      const dirX = toPx / distP;
      const dirZ = toPz / distP;

      let moveX = dirX * z.speed * speedMult;
      let moveZ = dirZ * z.speed * speedMult;

      if (z.type === 'spitter') {
        if (distP < 13.5) { moveX *= 0.15; moveZ *= 0.15; }
        z.spitCd -= dt;
        if (z.spitCd <= 0 && distP < 23) {
          z.spitCd = 2.5 + Math.random() * 0.9;
          this._spawnAcidProjectile(z.pos, dirX, dirZ, 14, z.dmg);
        }
      }

      if (z.type === 'boss') {
        if (z.bossChargeTime > 0) {
          z.bossChargeTime -= dt;
          moveX = z.bossChargeDir.x * z.speed * 3.1;
          moveZ = z.bossChargeDir.z * z.speed * 3.1;
          if (Math.random() < 0.6) this._spawnGlowBurst(z.pos.clone().setY(1.4), 0xff4520, 1, 3, 0.65);
        } else {
          z.bossTimer -= dt;
          if (z.bossTimer <= 0) {
            z.bossTimer = 4.0;
            if (Math.random() < 0.5) {
              const orbs = 12;
              for (let k = 0; k < orbs; k++) {
                const ang = (k / orbs) * Math.PI * 2 + this.time;
                this._spawnAcidProjectile(z.pos, Math.sin(ang), Math.cos(ang), 12, 16);
              }
              this._spawnShockwave(z.pos, 5.2, 0x45ff78);
            } else {
              z.bossChargeDir.set(dirX, 0, dirZ);
              z.bossChargeTime = 0.68;
              this._spawnShockwave(z.pos, 4.2, 0xff3b24);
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
        const minSep = z.radius + o.radius + 0.14;
        const dSq = sx * sx + sz * sz;
        if (dSq > 0.0001 && dSq < minSep * minSep) {
          const d = Math.sqrt(dSq);
          const push = (minSep - d) * 3.5;
          moveX += (sx / d) * push;
          moveZ += (sz / d) * push;
        }
      }

      z.pos.x += (moveX + z.vel.x) * dt;
      z.pos.z += (moveZ + z.vel.z) * dt;
      z.vel.multiplyScalar(Math.max(0, 1 - dt * 9));

      this._resolveObstacles(z.pos, z.radius);
      z.mesh.root.position.copy(z.pos);
      z.mesh.root.rotation.y = Math.atan2(dirX, dirZ);

      z.animPhase += dt * (z.type === 'runner' ? 14 : 8) * speedMult;
      const sw = Math.sin(z.animPhase);
      z.mesh.leftLeg.rotation.x = sw * 0.58;
      z.mesh.rightLeg.rotation.x = -sw * 0.58;
      z.mesh.body.rotation.z = sw * 0.08;
      z.mesh.body.position.y = Math.abs(sw) * 0.12;

      // Melee contact
      if (distP < z.radius + p.radius + 0.18 && z.attackCd <= 0) {
        z.attackCd = 0.72;
        this._damagePlayer(z.dmg);
        if (z.type === 'exploder') {
          z.hp = 0;
          this._killZombie(z);
          this.zombies.splice(i, 1);
          continue;
        }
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
      if (Math.hypot(ep.pos.x - p.pos.x, ep.pos.z - p.pos.z) < p.radius + 0.45) {
        this._damagePlayer(ep.dmg);
        remove = true;
      }
      if (remove) {
        this._spawnGroundHazard('acid', ep.pos, 1.85, 3.4);
        this.worldGroup.remove(ep.mesh);
        this.enemyProjectiles.splice(i, 1);
      }
    }

    // Ground Hazards (Enemy Acid Pools + Player Napalm Fire Pools)
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const hz = this.hazards[i];
      hz.life -= dt;
      if (hz.life <= 0) {
        this.worldGroup.remove(hz.mesh);
        hz.mat.dispose();
        this.hazards.splice(i, 1);
        continue;
      }
      hz.mat.opacity = Math.min(0.55, hz.life * 0.32);
      if (hz.kind === 'acid') {
        if (Math.hypot(hz.pos.x - p.pos.x, hz.pos.z - p.pos.z) < hz.radius && p.dashTimer <= 0) {
          this._damagePlayer(8);
        }
      } else {
        // Player Flame Dash napalm burns zombies walking over it!
        hz.tick += dt;
        if (hz.tick >= 0.35) {
          hz.tick = 0;
          for (const z of this.zombies) {
            if (z.hp <= 0) continue;
            if (Math.hypot(z.pos.x - hz.pos.x, z.pos.z - hz.pos.z) < hz.radius + z.radius) {
              z.burnTimer = Math.max(z.burnTimer, 2.0);
              z.burnDmg = Math.max(z.burnDmg, 16 * this.stats.flameDashLevel);
              this._damageZombie(z, 18 * this.stats.flameDashLevel, null, 0, false);
            }
          }
        }
      }
    }

    // Pickups (XP, Medkits, Airdrop Supply Crates)
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.life -= dt;
      pk.mesh.rotation.y += dt * 2.8;
      pk.mesh.position.y = 0.65 + Math.sin(this.time * 4.5 + pk.bobSeed) * 0.16;

      const dx = p.pos.x - pk.pos.x;
      const dz = p.pos.z - pk.pos.z;
      const d = Math.hypot(dx, dz);

      if (pk.kind !== 'supply' && d < s.magnetRadius) {
        const pull = 18 * dt;
        pk.pos.x += (dx / (d || 1)) * pull;
        pk.pos.z += (dz / (d || 1)) * pull;
        pk.mesh.position.x = pk.pos.x;
        pk.mesh.position.z = pk.pos.z;
      }

      if (d < p.radius + (pk.kind === 'supply' ? 1.1 : 0.72)) {
        if (pk.kind === 'medkit') {
          p.hp = Math.min(s.maxHp, p.hp + pk.value);
          sound.playPickup('medkit');
          this._spawnFloatingText(p.pos.clone().setY(2.5), `+${pk.value} HP`, 'heal');
        } else if (pk.kind === 'supply') {
          sound.playPickup('supply');
          this.overdriveTimer = 7.5;
          this.ui.updateOverdrive(this.overdriveTimer);
          this._spawnShockwave(p.pos, 7.0, 0xffd24c);
          this._spawnFloatingText(p.pos.clone().setY(3.0), 'CUỒNG NỘ & HÚT XP!', 'crit');
          // Also magnetically pull ALL XP gems on the entire map!
          for (const other of this.pickups) {
            if (other.kind === 'xp' || other.kind === 'xp_big') {
              other.pos.lerp(p.pos, 0.85);
            }
          }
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

    this._syncHud();
    this.radarAccum += dt;
    if (this.radarAccum >= 0.05) {
      this.radarAccum = 0;
      this._drawRadar();
    }
  }

  _spawnAcidProjectile(origin, dirX, dirZ, speed, dmg) {
    const mesh = new THREE.Mesh(this.acidGeo, this.sharedMats.acidBall);
    mesh.position.set(origin.x, 1.35, origin.z);
    this.worldGroup.add(mesh);
    this.enemyProjectiles.push({
      mesh,
      pos: new THREE.Vector3(origin.x, 1.35, origin.z),
      vx: dirX * speed,
      vz: dirZ * speed,
      dmg,
      life: 1.55,
    });
  }

  _triggerChainLightning(firstTarget, dmg, jumps) {
    let curr = firstTarget;
    const visited = new Set([firstTarget]);
    sound.playZap();
    for (let j = 0; j < jumps; j++) {
      let next = null;
      let minD = 9.5;
      for (const z of this.zombies) {
        if (z.hp <= 0 || visited.has(z)) continue;
        const d = Math.hypot(z.pos.x - curr.pos.x, z.pos.z - curr.pos.z);
        if (d < minD) { minD = d; next = z; }
      }
      if (!next) break;
      visited.add(next);
      this._spawnLightningArc(curr.pos, next.pos);
      this._damageZombie(next, dmg, null, 0, false);
      curr = next;
    }
  }

  _updateEffects(dt) {
    // Pooled Glow Particles
    for (let i = 0; i < this.particlePool.length; i++) {
      const pt = this.particlePool[i];
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        pt.obj.visible = false;
      } else {
        const k = pt.life / pt.maxLife;
        pt.vy -= pt.gravity * dt;
        pt.obj.position.x += pt.vx * dt;
        pt.obj.position.y = Math.max(0.1, pt.obj.position.y + pt.vy * dt);
        pt.obj.position.z += pt.vz * dt;
        pt.obj.scale.setScalar(pt.endScale + (pt.startScale - pt.endScale) * k);
        pt.mat.opacity = k;
      }
    }

    // Pooled Smoke Puffs
    for (let i = 0; i < this.smokePool.length; i++) {
      const sm = this.smokePool[i];
      if (!sm.active) continue;
      sm.life -= dt;
      if (sm.life <= 0) {
        sm.active = false;
        sm.obj.visible = false;
      } else {
        const prog = 1 - sm.life / sm.maxLife;
        sm.obj.position.x += sm.vx * dt;
        sm.obj.position.y += sm.vy * dt;
        sm.obj.position.z += sm.vz * dt;
        sm.obj.scale.setScalar(sm.startScale + (sm.endScale - sm.startScale) * prog);
        sm.mat.opacity = (1 - prog) * 0.55;
      }
    }

    // Pooled Brass Shell Casings
    for (let i = 0; i < this.shellPool.length; i++) {
      const sh = this.shellPool[i];
      if (!sh.active) continue;
      sh.life -= dt;
      if (sh.life <= 0) {
        sh.active = false;
        sh.obj.visible = false;
      } else {
        sh.vy -= 18 * dt;
        sh.obj.position.x += sh.vx * dt;
        sh.obj.position.y += sh.vy * dt;
        sh.obj.position.z += sh.vz * dt;
        if (sh.obj.position.y < 0.08) {
          sh.obj.position.y = 0.08;
          sh.vy *= -0.4;
          sh.vx *= 0.6;
          sh.vz *= 0.6;
        }
        sh.obj.rotation.x += dt * 18;
        sh.obj.rotation.z += dt * 14;
      }
    }

    // Expanding shockwave rings & lightning lines
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const ef = this.effects[i];
      ef.t += dt / ef.duration;
      if (ef.t >= 1) {
        this.worldGroup.remove(ef.mesh);
        if (ef.kind === 'line') ef.mesh.geometry.dispose();
        ef.mat.dispose();
        this.effects.splice(i, 1);
      } else if (ef.kind === 'ring') {
        const ease = 1 - (1 - ef.t) * (1 - ef.t);
        ef.mesh.scale.setScalar(0.5 + ease * ef.maxRadius);
        ef.mat.opacity = (1 - ef.t) * 0.92;
      } else if (ef.kind === 'line') {
        ef.mat.opacity = 1 - ef.t;
      }
    }

    // Pooled GPU-composited Floating Combat Text (translate3d = zero layout reflow!)
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (let i = 0; i < this.floatPool.length; i++) {
      const ft = this.floatPool[i];
      if (!ft.active) continue;
      ft.t += dt / ft.duration;
      if (ft.t >= 1) {
        ft.active = false;
        ft.el.style.display = 'none';
      } else {
        ft.worldPos.y += dt * 2.0;
        this._projVec.copy(ft.worldPos).project(this.camera);
        const sx = (this._projVec.x * 0.5 + 0.5) * w;
        const sy = (-this._projVec.y * 0.5 + 0.5) * h;
        ft.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
        ft.el.style.opacity = `${1 - ft.t * ft.t}`;
      }
    }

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
      const ang = this.time * 0.24;
      this.camera.position.set(Math.sin(ang) * 9.5, 7.6, 10.5 + Math.cos(ang) * 2.2);
      this.camera.lookAt(0, 1.35, -0.4);
      return;
    }

    const p = this.player;
    const aimSmooth = 1 - Math.exp(-5.5 * dt);
    const desiredAimX = Math.sin(p.aimAngle) * 2.2;
    const desiredAimZ = Math.cos(p.aimAngle) * 2.2;
    this.camAimOffset.x += (desiredAimX - this.camAimOffset.x) * aimSmooth;
    this.camAimOffset.z += (desiredAimZ - this.camAimOffset.z) * aimSmooth;

    const targetX = p.pos.x + this.camAimOffset.x;
    const targetZ = p.pos.z + this.camAimOffset.z;

    const camSmooth = 1 - Math.exp(-8.5 * dt);
    this.camera.position.x += (targetX - this.camera.position.x) * camSmooth;
    this.camera.position.y += (18.5 - this.camera.position.y) * camSmooth;
    this.camera.position.z += (targetZ + 14.2 - this.camera.position.z) * camSmooth;

    if (this.shakeTime > 0) {
      this.shakeTime -= dt;
      const mag = this.shakeIntensity * (this.shakeTime > 0 ? 1 : 0);
      this.camera.position.x += (Math.random() - 0.5) * mag;
      this.camera.position.y += (Math.random() - 0.5) * mag * 0.5;
    }

    this.camLookTarget.x += (targetX - this.camLookTarget.x) * camSmooth;
    this.camLookTarget.z += (targetZ - 0.4 - this.camLookTarget.z) * camSmooth;
    this.camera.lookAt(this.camLookTarget);
  }

  _syncHud() {
    if (!this.player) return;
    const remaining = this.waveSpawnQueue.length + this.zombies.length;
    const map = this._getMap();
    const waveLabel = this.gameMode === 'stage' ? `ĐỢT ${this.wave}/${map.wavesToClear}` : `ĐỢT ${this.wave}`;
    this.ui.updateHud({
      hp: Math.ceil(this.player.hp),
      maxHp: this.stats.maxHp,
      shield: Math.ceil(this.player.shield),
      maxShield: this.stats.maxShield,
      xpRatio: this.player.xp / this.player.xpNeeded,
      level: this.player.level,
      waveLabel,
      remaining,
      score: this.score,
      kills: this.kills,
      dashCdLeft: this.player.dashCooldownLeft,
      dashCdMax: this.stats.dashCooldown,
      grenadeCdLeft: this.player.grenadeCooldownLeft,
      grenadeCdMax: this.stats.grenadeCooldown,
      cryoCdLeft: this.player.cryoCooldownLeft,
      cryoCdMax: this.stats.cryoCooldown,
      strikeCdLeft: this.player.strikeCooldownLeft,
      strikeCdMax: this.stats.strikeCooldown,
    });
  }

  _drawRadar() {
    if (!this.player) return;
    const ctx = this.radarCtx;
    const size = this.radarCanvas.width;
    const half = size / 2;
    const scale = (half - 6) / ARENA_HALF;

    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(240, 236, 225, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(half, half, half * 0.45, 0, Math.PI * 2);
    ctx.arc(half, half, half * 0.85, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(130, 140, 148, 0.35)';
    for (const c of this.colliders) {
      ctx.fillRect(
        half + c.minX * scale,
        half + c.minZ * scale,
        Math.max(2, (c.maxX - c.minX) * scale),
        Math.max(2, (c.maxZ - c.minZ) * scale)
      );
    }

    for (const pk of this.pickups) {
      if (pk.kind === 'medkit') ctx.fillStyle = '#3dd072';
      else if (pk.kind === 'supply') ctx.fillStyle = '#ffd24c';
      else continue;
      ctx.fillRect(half + pk.pos.x * scale - 2.5, half + pk.pos.z * scale - 2.5, 5, 5);
    }

    for (const z of this.zombies) {
      const rx = half + z.pos.x * scale;
      const ry = half + z.pos.z * scale;
      ctx.fillStyle =
        z.type === 'boss'
          ? '#ff9c38'
          : z.type === 'exploder'
            ? '#ffba32'
            : z.type === 'spitter'
              ? '#45ff78'
              : '#e64242';
      ctx.beginPath();
      ctx.arc(rx, ry, z.type === 'boss' ? 4.8 : 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    const px = half + this.player.pos.x * scale;
    const py = half + this.player.pos.z * scale;
    ctx.strokeStyle = 'rgba(255, 186, 78, 0.78)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.sin(this.player.aimAngle) * 11, py + Math.cos(this.player.aimAngle) * 11);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px, py, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }

  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));
    const dt = Math.min(0.05, (now - this._lastFrame) / 1000);
    this._lastFrame = now;

    this.time += dt;
    this.updateArena(dt, this.time);

    if (this.state === 'title') {
      for (const item of this.showcaseAnimItems) {
        if (item.kind === 'hero') {
          item.mesh.upper.rotation.y = Math.sin(this.time * 0.9) * 0.45;
          item.mesh.charRoot.position.y = Math.sin(this.time * 2.6) * 0.04;
        } else {
          item.mesh.body.rotation.z = Math.sin(this.time * 2.4 + item.seed) * 0.06;
        }
      }
    } else if (this.state === 'playing') {
      this._updatePlaying(dt);
    }
    this._updateEffects(dt);
    this._updateCamera(dt);

    this.renderer.render(this.scene, this.camera);
  }
}
