export const PLAYER_CLASSES = {
  commando: {
    id: 'commando',
    name: 'Biệt Kích',
    weaponName: 'Súng Trường M4',
    maxHp: 115,
    speed: 9.6,
    damage: 28,
    fireRate: 6.8,
    pellets: 1,
    spread: 0.04,
    bulletSpeed: 48,
    bulletColor: 0xffcf5c,
    knockback: 3.4,
    dashCooldown: 2.5,
    grenadeCooldown: 7.0,
    cryoCooldown: 9.0,
    strikeCooldown: 18.0,
  },
  breacher: {
    id: 'breacher',
    name: 'Phá Vây',
    weaponName: 'Shotgun 12G',
    maxHp: 145,
    speed: 8.9,
    damage: 16,
    fireRate: 1.95,
    pellets: 5,
    spread: 0.34,
    bulletSpeed: 42,
    bulletColor: 0xff8a3d,
    knockback: 7.5,
    dashCooldown: 2.8,
    grenadeCooldown: 6.0,
    cryoCooldown: 8.5,
    strikeCooldown: 18.0,
  },
  recon: {
    id: 'recon',
    name: 'Trinh Sát',
    weaponName: 'Tiểu Liên MPX',
    maxHp: 100,
    speed: 11.0,
    damage: 17,
    fireRate: 11.4,
    pellets: 1,
    spread: 0.085,
    bulletSpeed: 50,
    bulletColor: 0xffe878,
    knockback: 2.2,
    dashCooldown: 1.85,
    grenadeCooldown: 7.0,
    cryoCooldown: 8.5,
    strikeCooldown: 16.5,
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
      stats.spread = Math.min(0.46, Math.max(stats.spread, 0.14) + 0.04);
    },
  },
  {
    id: 'rapid_fire',
    title: 'Nòng Xoay Liên Thanh',
    short: 'Tốc Bắn',
    rarity: 'common',
    rarityLabel: 'THƯỜNG',
    maxLevel: 6,
    desc: 'Tăng +22% tốc độ xả đạn cho vũ khí chính.',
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
    desc: 'Đạn phát nổ khi trúng mục tiêu, gây sát thương lan rộng kèm sóng xung kích.',
    apply(stats) {
      stats.explosiveLevel += 1;
    },
  },
  {
    id: 'ricochet',
    title: 'Đạn Dội Nảy (Ricochet)',
    short: 'Đạn Dội',
    rarity: 'rare',
    rarityLabel: 'HIẾM',
    maxLevel: 4,
    desc: 'Đạn nảy sang thêm +1 zombie lân cận sau khi trúng mục tiêu.',
    apply(stats) {
      stats.ricochet += 1;
    },
  },
  {
    id: 'frost_rounds',
    title: 'Đạn Đóng Băng',
    short: 'Đạn Băng',
    rarity: 'rare',
    rarityLabel: 'HIẾM',
    maxLevel: 4,
    desc: 'Làm chậm zombie trúng đạn tới 40% và tăng sức mạnh kỹ năng Xung Băng.',
    apply(stats) {
      stats.frostLevel += 1;
      stats.cryoCooldown = Math.max(4.5, stats.cryoCooldown * 0.88);
    },
  },
  {
    id: 'burn_rounds',
    title: 'Đạn Thiêu Đốt Napalm',
    short: 'Đạn Lửa',
    rarity: 'rare',
    rarityLabel: 'HIẾM',
    maxLevel: 4,
    desc: 'Thiêu đốt zombie trúng đạn gây sát thương cháy liên tục theo thời gian.',
    apply(stats) {
      stats.burnLevel += 1;
    },
  },
  {
    id: 'lightning',
    title: 'Đạn Hồ Quang Sét',
    short: 'Đạn Sét',
    rarity: 'rare',
    rarityLabel: 'HIẾM',
    maxLevel: 4,
    desc: 'Phóng tia sét cao thế lan truyền qua nhiều zombie cùng lúc.',
    apply(stats) {
      stats.lightningLevel += 1;
    },
  },
  {
    id: 'drone',
    title: 'Drone Hộ Vệ 3D',
    short: 'Drone',
    rarity: 'epic',
    rarityLabel: 'SỬ THI',
    maxLevel: 3,
    desc: 'Triệu hồi thêm +1 Drone bay quanh bạn và tự động bắn laser vào zombie.',
    apply(stats) {
      stats.droneCount += 1;
    },
  },
  {
    id: 'sawblades',
    title: 'Lưỡi Cưa Plasma',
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
    id: 'turret',
    title: 'Tháp Pháo Tự Động',
    short: 'Tháp Pháo',
    rarity: 'epic',
    rarityLabel: 'SỬ THI',
    maxLevel: 3,
    desc: 'Tự động thả Tháp Pháo 3D chiến đấu ngay trên bản đồ mỗi 15 giây.',
    apply(stats) {
      stats.turretLevel += 1;
    },
  },
  {
    id: 'energy_shield',
    title: 'Khiên Năng Lượng',
    short: 'Khiên',
    rarity: 'epic',
    rarityLabel: 'SỬ THI',
    maxLevel: 3,
    desc: 'Tạo khiên tự hồi phục chặn sát thương và phát nổ đẩy lùi zombie khi vỡ.',
    apply(stats, player) {
      stats.maxShield += 35;
      player.shield = stats.maxShield;
    },
  },
  {
    id: 'flame_dash',
    title: 'Lướt Lửa Hủy Diệt',
    short: 'Lướt Lửa',
    rarity: 'rare',
    rarityLabel: 'HIẾM',
    maxLevel: 4,
    desc: 'Lướt để lại vệt lửa đốt zombie, tăng +12% tốc chạy và giảm 18% hồi Lướt.',
    apply(stats) {
      stats.flameDashLevel += 1;
      stats.speed *= 1.12;
      stats.dashCooldown = Math.max(0.85, stats.dashCooldown * 0.82);
    },
  },
  {
    id: 'cluster_frag',
    title: 'Lựu Đạn Chùm Nổ',
    short: 'Lựu Đạn',
    rarity: 'rare',
    rarityLabel: 'HIẾM',
    maxLevel: 4,
    desc: 'Lựu đạn nổ lớn hơn +35% sát thương, văng bom bi phụ và hồi nhanh hơn.',
    apply(stats) {
      stats.clusterGrenadeLevel += 1;
      stats.grenadeDamage *= 1.32;
      stats.grenadeRadius += 1.1;
      stats.grenadeCooldown = Math.max(2.8, stats.grenadeCooldown * 0.84);
    },
  },
  {
    id: 'medic_vamp',
    title: 'Giáp Hút Sinh Lực',
    short: 'Hút Máu',
    rarity: 'common',
    rarityLabel: 'THƯỜNG',
    maxLevel: 5,
    desc: '+30 Máu tối đa, hồi ngay 45 Máu và tự hồi thêm máu mỗi 8 mạng hạ gục.',
    apply(stats, player) {
      stats.maxHp += 30;
      stats.vampLevel += 1;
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
    desc: '+13% tỉ lệ chí mạng (2.2× sát thương), tăng tầm hút XP và hồi Không Kích nhanh hơn.',
    apply(stats) {
      stats.critChance = Math.min(0.8, stats.critChance + 0.13);
      stats.magnetRadius += 2.6;
      stats.strikeCooldown = Math.max(8, stats.strikeCooldown * 0.88);
    },
  },
];

export function pickRandomUpgrades(levelsMap, count = 3) {
  const pool = UPGRADES.filter((u) => (levelsMap[u.id] || 0) < u.maxLevel);
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}
