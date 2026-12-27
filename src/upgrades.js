export const PLAYER_CLASSES = {
  commando: {
    id: 'commando',
    name: 'Biệt Kích',
    weaponName: 'Súng Trường M4',
    maxHp: 110,
    speed: 9.2,
    damage: 26,
    fireRate: 6.5, // shots per second
    pellets: 1,
    spread: 0.045,
    bulletSpeed: 44,
    bulletColor: 0xffc65c,
    knockback: 3.2,
    dashCooldown: 2.8,
    grenadeCooldown: 7.5,
  },
  breacher: {
    id: 'breacher',
    name: 'Phá Vây',
    weaponName: 'Shotgun 12G',
    maxHp: 135,
    speed: 8.5,
    damage: 15,
    fireRate: 1.85,
    pellets: 5,
    spread: 0.34,
    bulletSpeed: 38,
    bulletColor: 0xff8542,
    knockback: 7.2,
    dashCooldown: 3.1,
    grenadeCooldown: 6.5,
  },
  recon: {
    id: 'recon',
    name: 'Trinh Sát',
    weaponName: 'Tiểu Liên MPX',
    maxHp: 95,
    speed: 10.6,
    damage: 16,
    fireRate: 11.0,
    pellets: 1,
    spread: 0.095,
    bulletSpeed: 46,
    bulletColor: 0xffe47a,
    knockback: 2.0,
    dashCooldown: 2.0,
    grenadeCooldown: 7.5,
  },
};

export const UPGRADES = [
  {
    id: 'multishot',
    title: 'Đạn Chùm Tỏa',
    short: 'Đạn Chùm',
    rarity: 'epic',
    rarityLabel: 'SỬ THI',
    maxLevel: 4,
    desc: 'Bắn thêm +1 viên đạn mỗi phát, tăng mật độ hỏa lực quét đàn zombie.',
    apply(stats) {
      stats.pellets += 1;
      stats.spread = Math.min(0.45, Math.max(stats.spread, 0.14) + 0.04);
    },
  },
  {
    id: 'rapid_fire',
    title: 'Nòng Xoay Liên Thanh',
    short: 'Tốc Bắn',
    rarity: 'common',
    rarityLabel: 'THƯỜNG',
    maxLevel: 6,
    desc: 'Tăng +22% tốc độ bắn vũ khí chính.',
    apply(stats) {
      stats.fireRate *= 1.22;
    },
  },
  {
    id: 'heavy_rounds',
    title: 'Đạn Xuyên Giáp',
    short: 'Xuyên Giáp',
    rarity: 'rare',
    rarityLabel: 'HIẾM',
    maxLevel: 5,
    desc: 'Đạn xuyên qua thêm +1 mục tiêu và tăng +24% sát thương.',
    apply(stats) {
      stats.pierce += 1;
      stats.damage *= 1.24;
    },
  },
  {
    id: 'explosive_ammo',
    title: 'Đầu Đạn Nổ Nhiệt',
    short: 'Đạn Nổ',
    rarity: 'epic',
    rarityLabel: 'SỬ THI',
    maxLevel: 4,
    desc: 'Đạn phát nổ khi trúng mục tiêu, gây sát thương lan rộng xung quanh.',
    apply(stats) {
      stats.explosiveLevel += 1;
    },
  },
  {
    id: 'drone',
    title: 'Drone Hộ Vệ 3D',
    short: 'Drone',
    rarity: 'epic',
    rarityLabel: 'SỬ THI',
    maxLevel: 3,
    desc: 'Triệu hồi thêm +1 Drone bay quanh bạn và tự động bắn laser vào zombie gần nhất.',
    apply(stats) {
      stats.droneCount += 1;
    },
  },
  {
    id: 'sawblades',
    title: 'Lưỡi Cưa Quỹ Đạo',
    short: 'Lưỡi Cưa',
    rarity: 'rare',
    rarityLabel: 'HIẾM',
    maxLevel: 4,
    desc: 'Tạo lưỡi cưa năng lượng xoay quanh nhân vật, chém gục zombie áp sát.',
    apply(stats) {
      stats.sawbladeCount += 1;
    },
  },
  {
    id: 'lightning',
    title: 'Đạn Hồ Quang Sét',
    short: 'Đạn Sét',
    rarity: 'rare',
    rarityLabel: 'HIẾM',
    maxLevel: 4,
    desc: 'Tăng cơ hội phóng tia sét lan truyền qua các zombie lân cận.',
    apply(stats) {
      stats.lightningLevel += 1;
    },
  },
  {
    id: 'adrenaline',
    title: 'Giày Chiến Thuật',
    short: 'Tốc Độ',
    rarity: 'common',
    rarityLabel: 'THƯỜNG',
    maxLevel: 5,
    desc: 'Tăng +13% tốc độ di chuyển và giảm 18% thời gian hồi chiêu Lướt.',
    apply(stats) {
      stats.speed *= 1.13;
      stats.dashCooldown = Math.max(0.85, stats.dashCooldown * 0.82);
    },
  },
  {
    id: 'cluster_frag',
    title: 'Lựu Đạn Chấn Động',
    short: 'Lựu Đạn',
    rarity: 'rare',
    rarityLabel: 'HIẾM',
    maxLevel: 4,
    desc: 'Tăng +35% sát thương & bán kính nổ lựu đạn, giảm 18% thời gian hồi.',
    apply(stats) {
      stats.grenadeDamage *= 1.35;
      stats.grenadeRadius += 1.25;
      stats.grenadeCooldown = Math.max(2.6, stats.grenadeCooldown * 0.82);
    },
  },
  {
    id: 'medic',
    title: 'Áo Giáp & Hồi Máu',
    short: 'Sinh Lực',
    rarity: 'common',
    rarityLabel: 'THƯỜNG',
    maxLevel: 6,
    desc: 'Tăng +30 Máu tối đa và hồi phục ngay 45 Máu.',
    apply(stats, player) {
      stats.maxHp += 30;
      player.hp = Math.min(stats.maxHp, player.hp + 45);
    },
  },
  {
    id: 'scavenger',
    title: 'Tâm Ngắm Chí Mạng',
    short: 'Chí Mạng',
    rarity: 'common',
    rarityLabel: 'THƯỜNG',
    maxLevel: 5,
    desc: 'Tăng +12% tỉ lệ chí mạng (2x sát thương) và mở rộng tầm hút Ngọc XP.',
    apply(stats) {
      stats.critChance = Math.min(0.75, stats.critChance + 0.12);
      stats.magnetRadius += 2.6;
    },
  },
];

export function pickRandomUpgrades(levelsMap, count = 3) {
  const pool = UPGRADES.filter((u) => (levelsMap[u.id] || 0) < u.maxLevel);
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}
