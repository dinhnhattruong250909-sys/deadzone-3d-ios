import { DeadzoneGame } from './game.js';
import { UPGRADES } from './upgrades.js';
import { sound } from './audio.js';

const ui = {
  hud: document.getElementById('hud'),
  screenTitle: document.getElementById('screen-title'),
  screenLevelup: document.getElementById('screen-levelup'),
  screenPause: document.getElementById('screen-pause'),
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

  bestScoreVal: document.getElementById('best-score-val'),
  bestWaveVal: document.getElementById('best-wave-val'),

  upgradeGrid: document.getElementById('upgrade-grid'),
  levelupTitle: document.getElementById('levelup-title'),

  goWave: document.getElementById('go-wave'),
  goKills: document.getElementById('go-kills'),
  goScore: document.getElementById('go-score'),
  goLevel: document.getElementById('go-level'),
  newRecordBadge: document.getElementById('new-record-badge'),

  showScreen(name) {
    this.hud.classList.toggle('hidden', name === 'title');
    this.screenTitle.classList.toggle('hidden', name !== 'title');
    this.screenLevelup.classList.toggle('hidden', name !== 'levelup');
    this.screenPause.classList.toggle('hidden', name !== 'paused');
    this.screenGameover.classList.toggle('hidden', name !== 'gameover');
  },

  updateRecords(rec) {
    this.bestScoreVal.textContent = rec.bestScore.toLocaleString('vi-VN');
    this.bestWaveVal.textContent = String(rec.bestWave);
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
    this.waveText.textContent = `ĐỢT ${d.wave}`;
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

  showGameOver(summary) {
    this.goWave.textContent = String(summary.wave);
    this.goKills.textContent = String(summary.kills);
    this.goScore.textContent = summary.score.toLocaleString('vi-VN');
    this.goLevel.textContent = String(summary.level);
    this.newRecordBadge.classList.toggle('hidden', !summary.isNewRecord);
    this.showScreen('gameover');
  },
};

const game = new DeadzoneGame(ui);

document.querySelectorAll('.loadout-card').forEach((card) => {
  card.addEventListener('click', () => {
    document.querySelectorAll('.loadout-card').forEach((c) => c.classList.remove('active'));
    card.classList.add('active');
    game.setClass(card.dataset.class);
  });
});

document.getElementById('btn-start').addEventListener('click', () => game.startGame());
document.getElementById('btn-pause').addEventListener('click', () => game.pauseGame());
document.getElementById('btn-resume').addEventListener('click', () => game.resumeGame());
document.getElementById('btn-restart-pause').addEventListener('click', () => game.startGame());
document.getElementById('btn-retry').addEventListener('click', () => game.startGame());
document.getElementById('btn-home').addEventListener('click', () => game.returnToTitle());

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
