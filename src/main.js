import { DeadzoneGame } from './game.js';
import { UPGRADES, PLAYER_CLASSES } from './upgrades.js';
import { MAPS, DIFFICULTIES, HERO_SKINS, ZOMBIE_SKINS, ARMORY_UPGRADES } from './catalog.js';
import { sound } from './audio.js';

const ui = {
  hud: document.getElementById('hud'),
  screenTitle: document.getElementById('screen-title'),
  screenLevelup: document.getElementById('screen-levelup'),
  screenPause: document.getElementById('screen-pause'),
  screenVictory: document.getElementById('screen-victory'),
  screenGameover: document.getElementById('screen-gameover'),

  hpText: document.getElementById('hud-hp-text'),
  hpFill: document.getElementById('hud-hp-fill'),
  hpLag: document.getElementById('hud-hp-lag'),
  shieldWrap: document.getElementById('shield-bar-wrap'),
  shieldFill: document.getElementById('hud-shield-fill'),
  xpFill: document.getElementById('hud-xp-fill'),
  levelText: document.getElementById('hud-level'),
  skillsStrip: document.getElementById('hud-skills-strip'),
  waveText: document.getElementById('hud-wave'),
  remainingText: document.getElementById('hud-remaining'),
  scoreText: document.getElementById('hud-score'),
  killsText: document.getElementById('hud-kills'),

  comboPill: document.getElementById('combo-pill'),
  comboCount: document.getElementById('combo-count'),
  overdrivePill: document.getElementById('overdrive-pill'),
  overdriveText: document.getElementById('overdrive-text'),

  bossWrap: document.getElementById('boss-bar-wrap'),
  bossHpText: document.getElementById('boss-hp-text'),
  bossHpFill: document.getElementById('boss-hp-fill'),

  waveBanner: document.getElementById('wave-banner'),
  waveBannerKicker: document.getElementById('wave-banner-kicker'),
  waveBannerTitle: document.getElementById('wave-banner-title'),

  dashBtn: document.getElementById('btn-dash'),
  dashRing: document.getElementById('dash-cd-ring'),
  dashCdText: document.getElementById('dash-cd-text'),

  grenadeBtn: document.getElementById('btn-grenade'),
  grenadeRing: document.getElementById('grenade-cd-ring'),
  grenadeCdText: document.getElementById('grenade-cd-text'),

  cryoBtn: document.getElementById('btn-cryo'),
  cryoRing: document.getElementById('cryo-cd-ring'),
  cryoCdText: document.getElementById('cryo-cd-text'),

  strikeBtn: document.getElementById('btn-strike'),
  strikeRing: document.getElementById('strike-cd-ring'),
  strikeCdText: document.getElementById('strike-cd-text'),

  creditsVal: document.getElementById('credits-val'),
  bestScoreVal: document.getElementById('best-score-val'),
  bestWaveVal: document.getElementById('best-wave-val'),

  upgradeGrid: document.getElementById('upgrade-grid'),
  levelupTitle: document.getElementById('levelup-title'),

  vicMap: document.getElementById('vic-map'),
  vicCredits: document.getElementById('vic-credits'),
  vicKills: document.getElementById('vic-kills'),
  vicScore: document.getElementById('vic-score'),
  vicRecordBadge: document.getElementById('vic-record-badge'),

  goWave: document.getElementById('go-wave'),
  goKills: document.getElementById('go-kills'),
  goScore: document.getElementById('go-score'),
  goCredits: document.getElementById('go-credits'),
  newRecordBadge: document.getElementById('new-record-badge'),

  showScreen(name) {
    this.hud.classList.toggle('hidden', name === 'title');
    this.screenTitle.classList.toggle('hidden', name !== 'title');
    this.screenLevelup.classList.toggle('hidden', name !== 'levelup');
    this.screenPause.classList.toggle('hidden', name !== 'paused');
    this.screenVictory.classList.toggle('hidden', name !== 'victory');
    this.screenGameover.classList.toggle('hidden', name !== 'gameover');
    if (name === 'title') {
      renderMaps();
      renderArmory();
    }
  },

  updateRecords(save) {
    this.creditsVal.textContent = (save.credits || 0).toLocaleString('vi-VN');
    this.bestScoreVal.textContent = (save.bestScore || 0).toLocaleString('vi-VN');
    this.bestWaveVal.textContent = String(save.bestWave || 0);
  },

  syncSelectedMap(mapId) {
    document.querySelectorAll('#map-grid .map-card').forEach((el) => {
      el.classList.toggle('active', el.dataset.map === mapId);
    });
    updateSummaryLine();
  },

  updateCombo(combo) {
    if (combo < 3) {
      this.comboPill.classList.add('hidden');
      return;
    }
    this.comboPill.classList.remove('hidden');
    this.comboCount.textContent = `x${combo}`;
  },

  updateOverdrive(timeLeft) {
    if (timeLeft <= 0.05) {
      this.overdrivePill.classList.add('hidden');
      return;
    }
    this.overdrivePill.classList.remove('hidden');
    this.overdriveText.textContent = `CUỒNG NỘ ${timeLeft.toFixed(1)}s`;
  },

  updateHud(d) {
    const hpPct = Math.max(0, Math.min(100, (d.hp / d.maxHp) * 100));
    this.hpText.textContent = d.maxShield > 0 ? `${d.hp}/${d.maxHp} · +${d.shield}` : `${d.hp} / ${d.maxHp}`;
    this.hpFill.style.width = `${hpPct}%`;
    this.hpLag.style.width = `${hpPct}%`;

    if (d.maxShield > 0) {
      this.shieldWrap.classList.remove('hidden');
      this.shieldFill.style.width = `${Math.max(0, Math.min(100, (d.shield / d.maxShield) * 100))}%`;
    } else {
      this.shieldWrap.classList.add('hidden');
    }

    this.xpFill.style.width = `${Math.max(0, Math.min(100, d.xpRatio * 100))}%`;
    this.levelText.textContent = `CẤP ${d.level}`;
    this.waveText.textContent = d.waveLabel;
    this.remainingText.textContent = `CÒN ${d.remaining}`;
    this.scoreText.textContent = d.score.toLocaleString('vi-VN');
    this.killsText.textContent = String(d.kills);

    const C = 125.66;
    const setCd = (btn, ring, textEl, left, max) => {
      if (left > 0.05) {
        btn.classList.add('on-cd');
        ring.style.strokeDashoffset = String(C * Math.min(1, left / max));
        textEl.textContent = left >= 10 ? String(Math.ceil(left)) : left.toFixed(1);
        textEl.classList.remove('hidden');
      } else {
        btn.classList.remove('on-cd');
        ring.style.strokeDashoffset = '0';
        textEl.classList.add('hidden');
      }
    };
    setCd(this.dashBtn, this.dashRing, this.dashCdText, d.dashCdLeft, d.dashCdMax);
    setCd(this.grenadeBtn, this.grenadeRing, this.grenadeCdText, d.grenadeCdLeft, d.grenadeCdMax);
    setCd(this.cryoBtn, this.cryoRing, this.cryoCdText, d.cryoCdLeft, d.cryoCdMax);
    setCd(this.strikeBtn, this.strikeRing, this.strikeCdText, d.strikeCdLeft, d.strikeCdMax);
  },

  updateSkillsStrip(levels) {
    this.skillsStrip.innerHTML = '';
    for (const [id, lvl] of Object.entries(levels)) {
      const def = UPGRADES.find((u) => u.id === id);
      if (!def) continue;
      const chip = document.createElement('span');
      chip.className = 'skill-chip';
      chip.textContent = `${def.short} +${lvl}`;
      this.skillsStrip.appendChild(chip);
    }
  },

  updateBossBar(boss) {
    if (!boss || boss.hp <= 0) {
      this.bossWrap.classList.add('hidden');
      return;
    }
    this.bossWrap.classList.remove('hidden');
    const hp = Math.max(0, Math.ceil(boss.hp));
    this.bossHpText.textContent = `${hp} / ${boss.maxHp}`;
    this.bossHpFill.style.width = `${(hp / boss.maxHp) * 100}%`;
  },

  showWaveBanner(kicker, title) {
    this.waveBannerKicker.textContent = kicker;
    this.waveBannerTitle.textContent = title;
    this.waveBanner.classList.remove('hidden');
  },

  hideWaveBanner() {
    this.waveBanner.classList.add('hidden');
  },

  showLevelUp(level, choices, levelsMap, onPick) {
    this.levelupTitle.textContent = `ĐẠT CẤP ${level} — CHỌN 1 KỸ NĂNG`;
    this.upgradeGrid.innerHTML = '';
    choices.forEach((upg, idx) => {
      const currLvl = levelsMap[upg.id] || 0;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `upgrade-card ${upg.rarity}`;
      btn.innerHTML = `
        <div class="upg-top">
          <span class="upg-rarity">${upg.rarityLabel}</span>
          <span class="upg-lvl">Cấp ${currLvl} → ${currLvl + 1}</span>
        </div>
        <div class="upg-title">${upg.title}</div>
        <div class="upg-desc">${upg.desc}</div>
        <div class="upg-key">Nhấn chọn · Phím [${idx + 1}]</div>
      `;
      btn.addEventListener('click', () => onPick(idx));
      this.upgradeGrid.appendChild(btn);
    });
    this.showScreen('levelup');
  },

  showVictory(s) {
    this.vicMap.textContent = `${s.mapName} · ${s.diffName}`;
    this.vicCredits.textContent = `+${s.credits.toLocaleString('vi-VN')}`;
    this.vicKills.textContent = String(s.kills);
    this.vicScore.textContent = s.score.toLocaleString('vi-VN');
    this.vicRecordBadge.classList.toggle('hidden', !s.isNewRecord);
    this.showScreen('victory');
  },

  showGameOver(summary) {
    this.goWave.textContent = String(summary.wave);
    this.goKills.textContent = String(summary.kills);
    this.goScore.textContent = summary.score.toLocaleString('vi-VN');
    this.goCredits.textContent = `+${(summary.credits || 0).toLocaleString('vi-VN')}`;
    this.newRecordBadge.classList.toggle('hidden', !summary.isNewRecord);
    this.showScreen('gameover');
  },
};

const game = new DeadzoneGame(ui);

// === POPULATE LOBBY CARDS ===
const mapGrid = document.getElementById('map-grid');
function renderMaps() {
  mapGrid.innerHTML = '';
  for (const m of MAPS) {
    const cleared = Boolean(game.saveData.clearedMaps?.[m.id]);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.map = m.id;
    btn.className = `map-card ${game.selectedMapId === m.id ? 'active' : ''}`;
    btn.innerHTML = `
      <div class="map-head">
        <span class="map-name">${m.name}</span>
        ${cleared ? '<span class="map-badge cleared">ĐÃ QUA</span>' : `<span class="map-badge">${m.wavesToClear} ĐỢT</span>`}
      </div>
      <div class="map-desc">${m.desc}</div>
    `;
    btn.addEventListener('click', () => {
      game.setMap(m.id);
      renderMaps();
      updateSummaryLine();
    });
    mapGrid.appendChild(btn);
  }
}

const diffGrid = document.getElementById('diff-grid');
function renderDifficulties() {
  diffGrid.innerHTML = '';
  for (const d of DIFFICULTIES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.diff = d.id;
    btn.className = `pill-btn ${game.selectedDifficultyId === d.id ? 'active' : ''}`;
    btn.style.setProperty('--pill-color', d.color);
    btn.innerHTML = `<span>${d.short}</span>`;
    btn.title = d.desc;
    btn.addEventListener('click', () => {
      game.setDifficulty(d.id);
      renderDifficulties();
      updateSummaryLine();
    });
    diffGrid.appendChild(btn);
  }
}

const heroSkinGrid = document.getElementById('hero-skin-grid');
function renderHeroSkins() {
  heroSkinGrid.innerHTML = '';
  for (const sk of HERO_SKINS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `skin-card ${game.selectedHeroSkinId === sk.id ? 'active' : ''}`;
    btn.innerHTML = `
      <span class="swatch-pair">
        <i style="background:${sk.swatch}"></i>
        <i style="background:${sk.accentSwatch}"></i>
      </span>
      <span class="skin-name">${sk.name}</span>
    `;
    btn.addEventListener('click', () => {
      game.setHeroSkin(sk.id);
      renderHeroSkins();
      updateSummaryLine();
    });
    heroSkinGrid.appendChild(btn);
  }
}

const zombieSkinGrid = document.getElementById('zombie-skin-grid');
function renderZombieSkins() {
  zombieSkinGrid.innerHTML = '';
  for (const zk of ZOMBIE_SKINS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `skin-card ${game.selectedZombieSkinId === zk.id ? 'active' : ''}`;
    btn.innerHTML = `
      <span class="swatch-pair">
        <i style="background:${zk.swatch}"></i>
        <i style="background:${zk.eyeSwatch}"></i>
      </span>
      <span class="skin-name">${zk.name}</span>
    `;
    btn.addEventListener('click', () => {
      game.setZombieSkin(zk.id);
      renderZombieSkins();
      updateSummaryLine();
    });
    zombieSkinGrid.appendChild(btn);
  }
}

const armoryGrid = document.getElementById('armory-grid');
function renderArmory() {
  armoryGrid.innerHTML = '';
  for (const up of ARMORY_UPGRADES) {
    const rank = game.saveData.armory?.[up.id] || 0;
    const maxed = rank >= up.maxRank;
    const cost = up.baseCost + rank * up.stepCost;
    const canBuy = !maxed && game.saveData.credits >= cost;
    const card = document.createElement('div');
    card.className = 'armory-card';
    card.innerHTML = `
      <div class="armory-top">
        <span class="armory-name">${up.name}</span>
        <span class="armory-rank">Cấp ${rank}/${up.maxRank}</span>
      </div>
      <div class="armory-desc">${up.desc}</div>
      <button type="button" class="armory-buy-btn ${maxed ? 'maxed' : canBuy ? 'ready' : 'locked'}">
        ${maxed ? 'ĐÃ TỐI ĐA' : `NÂNG CẤP · ${cost} XU`}
      </button>
    `;
    card.querySelector('button').addEventListener('click', () => {
      sound.unlock();
      if (game.buyArmoryUpgrade(up.id)) renderArmory();
    });
    armoryGrid.appendChild(card);
  }
}

const summaryEl = document.getElementById('lobby-selection-summary');
function updateSummaryLine() {
  const m = MAPS.find((x) => x.id === game.selectedMapId) || MAPS[0];
  const d = DIFFICULTIES.find((x) => x.id === game.selectedDifficultyId) || DIFFICULTIES[1];
  const c = PLAYER_CLASSES[game.selectedClass] || PLAYER_CLASSES.commando;
  const h = HERO_SKINS.find((x) => x.id === game.selectedHeroSkinId) || HERO_SKINS[0];
  const z = ZOMBIE_SKINS.find((x) => x.id === game.selectedZombieSkinId) || ZOMBIE_SKINS[0];
  const modeStr = game.gameMode === 'stage' ? `Vượt ${m.wavesToClear} đợt` : 'Vô tận';
  summaryEl.textContent = `${m.shortName} (${modeStr}) · ${d.short} · ${c.name} · Skin ${h.name} / Zombie ${z.name}`;
}

renderMaps();
renderDifficulties();
renderHeroSkins();
renderZombieSkins();
renderArmory();
updateSummaryLine();

// Lobby Tabs
const tabPanels = {
  play: document.getElementById('tab-play'),
  skins: document.getElementById('tab-skins'),
  armory: document.getElementById('tab-armory'),
};
document.querySelectorAll('#lobby-tabs .lobby-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('#lobby-tabs .lobby-tab').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    const key = tab.dataset.tab;
    Object.entries(tabPanels).forEach(([k, el]) => el.classList.toggle('hidden', k !== key));
  });
});

// Mode pills
document.querySelectorAll('#mode-grid .pill-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#mode-grid .pill-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    game.setGameMode(btn.dataset.mode);
    updateSummaryLine();
  });
});

// Class selection cards
document.querySelectorAll('.loadout-card').forEach((card) => {
  card.addEventListener('click', () => {
    document.querySelectorAll('.loadout-card').forEach((c) => c.classList.remove('active'));
    card.classList.add('active');
    game.setClass(card.dataset.class);
    updateSummaryLine();
  });
});

// Main action buttons
document.getElementById('btn-start').addEventListener('click', () => game.startGame());
document.getElementById('btn-pause').addEventListener('click', () => game.pauseGame());
document.getElementById('btn-resume').addEventListener('click', () => game.resumeGame());
document.getElementById('btn-restart-pause').addEventListener('click', () => game.startGame());
document.getElementById('btn-home-pause').addEventListener('click', () => game.returnToTitle());
document.getElementById('btn-retry').addEventListener('click', () => game.startGame());
document.getElementById('btn-home').addEventListener('click', () => game.returnToTitle());
document.getElementById('btn-next-map').addEventListener('click', () => game.advanceToNextMap());
document.getElementById('btn-continue-endless').addEventListener('click', () => game.continueEndlessAfterVictory());
document.getElementById('btn-home-victory').addEventListener('click', () => game.returnToTitle());

const iconSoundOn = document.getElementById('icon-sound-on');
const iconSoundOff = document.getElementById('icon-sound-off');
document.getElementById('btn-mute').addEventListener('click', () => {
  sound.unlock();
  const muted = sound.toggleMute();
  iconSoundOn.classList.toggle('hidden', muted);
  iconSoundOff.classList.toggle('hidden', !muted);
});

document.getElementById('toggle-aim-assist').addEventListener('change', (e) => {
  game.setAimAssist(e.target.checked);
});

// Intro Splash sequence (fades out after ~2.0s or immediately on tap/click!)
const introSplash = document.getElementById('intro-splash');
let introDone = false;
function dismissIntro() {
  if (introDone || !introSplash) return;
  introDone = true;
  introSplash.classList.add('fade-out');
  setTimeout(() => introSplash.classList.add('hidden'), 460);
}
introSplash.addEventListener('pointerdown', () => {
  sound.unlock();
  dismissIntro();
});
setTimeout(dismissIntro, 2000);

// Portrait orientation guard
const portraitGuard = document.getElementById('portrait-guard');
let ignorePortrait = false;
document.getElementById('btn-ignore-portrait').addEventListener('click', () => {
  ignorePortrait = true;
  portraitGuard.classList.add('hidden');
});

function checkOrientation() {
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  const isPortrait = window.innerHeight > window.innerWidth + 40;
  portraitGuard.classList.toggle('hidden', !isTouch || !isPortrait || ignorePortrait);
}
window.addEventListener('resize', checkOrientation);
window.addEventListener('orientationchange', checkOrientation);
checkOrientation();
