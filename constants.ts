import {SpriteConfig} from './utils/helper';

/**
 * Configuration for Prism Orbit.
 */
export const CONFIG = {
  // Core Game Initialization
  title: {
    value: 'Prism Orbit',
    type: 'string',
    label: 'Game Title',
    group: 'GAME',
  },
  playerSprite: {
    value: undefined as SpriteConfig | undefined,
    type: 'sprite',
    label: 'Player Sprite',
    group: 'Visuals',
  },
  baseCanvasWidth: {
    value: 1376,
    type: 'number',
    label: 'Base Canvas Width',
    group: 'GAME',
  },
  baseCanvasHeight: {
    value: 768,
    type: 'number',
    label: 'Base Canvas Height',
    group: 'GAME',
  },

  // System Constants for Fixed-Timestep Loop
  targetFPS: {
    value: 60,
    type: 'number',
    label: 'Target FPS',
    group: 'SYSTEM',
  },
  stepMs: {
    value: 1000 / 60,
    type: 'number',
    label: 'Step MS',
    group: 'SYSTEM',
  },
  maxSubSteps: {
    value: 5,
    type: 'number',
    label: 'Max Sub Steps',
    group: 'SYSTEM',
  },

  // Thematic Aesthetics (Glassmorphism Astral Observatory)
  backgroundColor: {
    value: '#0b1020',
    type: 'color',
    label: 'Background Color',
    group: 'THEME',
  },
  primaryColor: {
    value: '#f59e0b',
    type: 'color',
    label: 'Primary Color',
    group: 'THEME',
  },
  fontFamily: {
    value: '"Outfit", system-ui, sans-serif',
    type: 'string',
    label: 'Font Family',
    group: 'THEME',
  },

  // Audio Defaults
  defaultMusicVolume: {
    value: 0.25,
    type: 'number',
    label: 'Default Music Volume',
    group: 'AUDIO',
  },
  defaultSfxVolume: {
    value: 0.65,
    type: 'number',
    label: 'Default SFX Volume',
    group: 'AUDIO',
  },

  // World & Orbital Physics
  orbitRadius: {
    value: 102,
    type: 'number',
    label: 'Astrolabe Orbit Radius',
    group: 'World',
  },
  angularSpeedDeg: {
    value: 280,
    type: 'number',
    label: 'Ring Rotation Speed (deg/s)',
    group: 'World',
  },
  baseScrollSpeed: {
    value: 230,
    type: 'number',
    label: 'Base Scroll Speed',
    group: 'World',
  },
  boltSpeed: {
    value: 1480,
    type: 'number',
    label: 'Harmonic Bolt Speed',
    group: 'World',
  },
  phaseFlipCooldown: {
    value: 1.2,
    type: 'number',
    label: 'Phase Flip Cooldown (s)',
    group: 'World',
  },
  phaseFlipInvulnSec: {
    value: 0.14,
    type: 'number',
    label: 'Phase Flip Shimmer (s)',
    group: 'World',
  },

  // Rules & Economy
  startingIntegrity: {
    value: 3,
    type: 'number',
    label: 'Aegis Integrity Shields',
    group: 'Rules',
  },
  startingCharges: {
    value: 12,
    type: 'number',
    label: 'Starting Pulse Charges',
    group: 'Rules',
  },
  maxCharges: {
    value: 25,
    type: 'number',
    label: 'Max Pulse Charges',
    group: 'Rules',
  },
  chargeNodeRefill: {
    value: 3,
    type: 'number',
    label: 'Charge Node Refill',
    group: 'Rules',
  },
  autoRechargeSec: {
    value: 2.5,
    type: 'number',
    label: 'Emergency Recharge (s)',
    group: 'Rules',
  },
  hitInvulnSec: {
    value: 1.1,
    type: 'number',
    label: 'Post-Hit Invulnerability (s)',
    group: 'Rules',
  },
  fireCooldownSec: {
    value: 0.16,
    type: 'number',
    label: 'Pulse Fire Cooldown (s)',
    group: 'Rules',
  },
  sectorDistanceBase: {
    value: 7300,
    type: 'number',
    label: 'Sector 1 Distance',
    group: 'Rules',
  },
  scorePerPrismGate: {
    value: 100,
    type: 'number',
    label: 'Score Per Prism Gate',
    group: 'Rules',
  },
  scorePerChromaticLock: {
    value: 160,
    type: 'number',
    label: 'Score Per Chromatic Lock',
    group: 'Rules',
  },
  scorePerChargeNode: {
    value: 120,
    type: 'number',
    label: 'Score Per Charge Node',
    group: 'Rules',
  },
  maxStreakMultiplier: {
    value: 5,
    type: 'number',
    label: 'Max Focus Streak Multiplier',
    group: 'Rules',
  },
  aegisInvincibilitySec: {
    value: 10,
    type: 'number',
    label: 'Aegis Relic Duration (s)',
    group: 'Rules',
  },

  // Controls & Analog Shaping
  touchDeadZone: {
    value: 0.14,
    type: 'number',
    label: 'Touch Stick Dead Zone',
    group: 'CONTROLS',
  },
  touchSteerExpo: {
    value: 1.55,
    type: 'number',
    label: 'Touch Stick Curve',
    group: 'CONTROLS',
  },
  steerRate: {
    value: 24,
    type: 'number',
    label: 'Rotation Accel Rate',
    group: 'CONTROLS',
  },
  steerReturnRate: {
    value: 18,
    type: 'number',
    label: 'Rotation Damping Rate',
    group: 'CONTROLS',
  },
  stickRadiusPx: {
    value: 58,
    type: 'number',
    label: 'Touch Stick Travel (px)',
    group: 'CONTROLS',
  },
  aimAssistHorizontalPx: {
    value: 11,
    type: 'number',
    label: 'Touch Aim Generosity (px)',
    group: 'CONTROLS',
  },

  // Asset Dimensions & Aspect Ratios (derived directly from read_assets_metadata)
  assetBackdropAspectRatio: {
    value: 1376 / 768,
    type: 'number',
    label: 'Observatory Backdrop Aspect Ratio',
    group: 'ASSETS',
  },
  assetBackdropWidth: {
    value: 1376,
    type: 'number',
    label: 'Observatory Backdrop Width',
    group: 'ASSETS',
  },
  assetBackdropHeight: {
    value: 768,
    type: 'number',
    label: 'Observatory Backdrop Height',
    group: 'ASSETS',
  },
  assetSolarCoreAspectRatio: {
    value: 587 / 587,
    type: 'number',
    label: 'Solar Core Aspect Ratio',
    group: 'ASSETS',
  },
  assetSolarCoreWidth: {
    value: 50,
    type: 'number',
    label: 'Solar Core Width',
    group: 'ASSETS',
  },
  assetSolarCoreHeight: {
    value: 50,
    type: 'number',
    label: 'Solar Core Height',
    group: 'ASSETS',
  },
  assetLunarCoreAspectRatio: {
    value: 454 / 564,
    type: 'number',
    label: 'Lunar Core Aspect Ratio',
    group: 'ASSETS',
  },
  assetLunarCoreWidth: {
    value: Math.round(54 * (454 / 564)),
    type: 'number',
    label: 'Lunar Core Width',
    group: 'ASSETS',
  },
  assetLunarCoreHeight: {
    value: 54,
    type: 'number',
    label: 'Lunar Core Height',
    group: 'ASSETS',
  },
  assetSolarBoltAspectRatio: {
    value: 847 / 211,
    type: 'number',
    label: 'Solar Harmonic Bolt Aspect Ratio',
    group: 'ASSETS',
  },
  assetSolarBoltWidth: {
    value: Math.round(19 * (847 / 211)),
    type: 'number',
    label: 'Solar Harmonic Bolt Width',
    group: 'ASSETS',
  },
  assetSolarBoltHeight: {
    value: 19,
    type: 'number',
    label: 'Solar Harmonic Bolt Height',
    group: 'ASSETS',
  },
  assetLunarBoltAspectRatio: {
    value: 862 / 242,
    type: 'number',
    label: 'Lunar Harmonic Bolt Aspect Ratio',
    group: 'ASSETS',
  },
  assetLunarBoltWidth: {
    value: Math.round(20 * (862 / 242)),
    type: 'number',
    label: 'Lunar Harmonic Bolt Width',
    group: 'ASSETS',
  },
  assetLunarBoltHeight: {
    value: 20,
    type: 'number',
    label: 'Lunar Harmonic Bolt Height',
    group: 'ASSETS',
  },
  assetObsidianMonolithAspectRatio: {
    value: 195 / 842,
    type: 'number',
    label: 'Obsidian Monolith Aspect Ratio',
    group: 'ASSETS',
  },
  assetObsidianMonolithWidth: {
    value: Math.round(180 * (195 / 842)),
    type: 'number',
    label: 'Obsidian Monolith Width',
    group: 'ASSETS',
  },
  assetObsidianMonolithHeight: {
    value: 180,
    type: 'number',
    label: 'Obsidian Monolith Height',
    group: 'ASSETS',
  },
  assetVioletGateAspectRatio: {
    value: 349 / 808,
    type: 'number',
    label: 'Violet Prism Gate Aspect Ratio',
    group: 'ASSETS',
  },
  assetVioletGateWidth: {
    value: Math.round(155 * (349 / 808)),
    type: 'number',
    label: 'Violet Prism Gate Width',
    group: 'ASSETS',
  },
  assetVioletGateHeight: {
    value: 155,
    type: 'number',
    label: 'Violet Prism Gate Height',
    group: 'ASSETS',
  },
  assetSolarLockAspectRatio: {
    value: 308 / 754,
    type: 'number',
    label: 'Solar Prism Lock Aspect Ratio',
    group: 'ASSETS',
  },
  assetSolarLockWidth: {
    value: Math.round(155 * (308 / 754)),
    type: 'number',
    label: 'Solar Prism Lock Width',
    group: 'ASSETS',
  },
  assetSolarLockHeight: {
    value: 155,
    type: 'number',
    label: 'Solar Prism Lock Height',
    group: 'ASSETS',
  },
  assetLunarLockAspectRatio: {
    value: 222 / 696,
    type: 'number',
    label: 'Lunar Prism Lock Aspect Ratio',
    group: 'ASSETS',
  },
  assetLunarLockWidth: {
    value: Math.round(158 * (222 / 696)),
    type: 'number',
    label: 'Lunar Prism Lock Width',
    group: 'ASSETS',
  },
  assetLunarLockHeight: {
    value: 158,
    type: 'number',
    label: 'Lunar Prism Lock Height',
    group: 'ASSETS',
  },
  assetChargeNodeAspectRatio: {
    value: 590 / 822,
    type: 'number',
    label: 'Octahedron Charge Node Aspect Ratio',
    group: 'ASSETS',
  },
  assetChargeNodeWidth: {
    value: Math.round(64 * (590 / 822)),
    type: 'number',
    label: 'Octahedron Charge Node Width',
    group: 'ASSETS',
  },
  assetChargeNodeHeight: {
    value: 64,
    type: 'number',
    label: 'Octahedron Charge Node Height',
    group: 'ASSETS',
  },
  assetAegisRelicAspectRatio: {
    value: 631 / 630,
    type: 'number',
    label: 'Aegis Relic Aspect Ratio',
    group: 'ASSETS',
  },
  assetAegisRelicWidth: {
    value: Math.round(58 * (631 / 630)),
    type: 'number',
    label: 'Aegis Relic Width',
    group: 'ASSETS',
  },
  assetAegisRelicHeight: {
    value: 58,
    type: 'number',
    label: 'Aegis Relic Height',
    group: 'ASSETS',
  },
};

// Merge customized config values if present (injected by Playground)
const {playgroundConfig} = globalThis as {
  playgroundConfig?: Record<string, unknown>;
};
if (playgroundConfig) {
  for (const [key, value] of Object.entries(playgroundConfig)) {
    if (key in CONFIG) {
      Object.assign(CONFIG[key as keyof typeof CONFIG], {value});
    }
  }
}

/**
 * Type helper for reading values in game code.
 */
export type ConfigKey = keyof typeof CONFIG;

/**
 * Gets a configuration value by key.
 */
export function getConfig<K extends ConfigKey>(
  key: K,
): (typeof CONFIG)[K]['value'] {
  return CONFIG[key].value;
}

export const PRESETS = {};

// Thematic Palette & Typography Tokens
export const THEME = {
  bgDeep: '#0b1020',
  bgPanel: '#121a30',
  bgPanelElevated: '#1a2442',
  brass: '#d9b36c',
  brassBright: '#f6d88b',
  solar: '#f59e0b',
  solarGlow: '#fde68a',
  lunar: '#10b981',
  lunarGlow: '#6ee7b7',
  violet: '#a855f7',
  violetGlow: '#e9d5ff',
  crimson: '#f43f5e',
  chargeCyan: '#22d3ee',
  chargeGold: '#fbbf24',
  aegisPearl: '#f8fafc',
  aegisGold: '#fde68a',
  railLine: 'rgba(217, 179, 108, 0.42)',
  displayFont: '"Cinzel", Georgia, serif',
  bodyFont: '"Outfit", system-ui, sans-serif',
};

export interface SectorDefinition {
  id: number;
  name: string;
  subtitle: string;
  obstacleBadge: string;
  briefingNote: string;
  scrollMultiplier: number;
  distanceMultiplier: number;
  waveSpacingSec: number;
  allowChromaticLocks: boolean;
  allowMovingNodes: boolean;
  complexity: number;
}

export const TOTAL_SECTORS = 25;

export const SECTORS: SectorDefinition[] = [
  {
    id: 1,
    name: 'Twilight Threshold',
    subtitle: 'Dodge Obsidian Monoliths & Shatter Violet Gates',
    obstacleBadge: 'Monoliths · Violet Gates',
    briefingNote:
      'Focus on smooth orbital dodging and blasting amethyst Violet Prism Gates with either core bolt.',
    scrollMultiplier: 1.0,
    distanceMultiplier: 1.0,
    waveSpacingSec: 2.05,
    allowChromaticLocks: false,
    allowMovingNodes: false,
    complexity: 1,
  },
  {
    id: 2,
    name: 'Chromatic Meridian',
    subtitle: 'Match Solar & Lunar Prism Locks to Core Bolts',
    obstacleBadge: 'Solar & Lunar Locks',
    briefingNote:
      'Chromatic Locks activate! Amber Solar Locks need Solar bolts; emerald Lunar Locks need Lunar bolts.',
    scrollMultiplier: 1.14,
    distanceMultiplier: 1.12,
    waveSpacingSec: 1.88,
    allowChromaticLocks: true,
    allowMovingNodes: false,
    complexity: 2,
  },
  {
    id: 3,
    name: 'Twin-Axis Gallery',
    subtitle: 'Thread Monolith Corridors & Harvest Drift Nodes',
    obstacleBadge: 'Drifting Nodes · Slaloms',
    briefingNote:
      'Charge Nodes now drift sideways across lanes—lead your Pulse shots and weave past staggered monoliths.',
    scrollMultiplier: 1.28,
    distanceMultiplier: 1.24,
    waveSpacingSec: 1.72,
    allowChromaticLocks: true,
    allowMovingNodes: true,
    complexity: 3,
  },
  {
    id: 4,
    name: 'Harmonic Spire',
    subtitle: 'Master Rapid Phase Flips Under Crossfire',
    obstacleBadge: 'Phase-Flip Lock Duos',
    briefingNote:
      'Faster descent speed and alternating Chromatic Locks reward crisp 180° Phase Flips.',
    scrollMultiplier: 1.42,
    distanceMultiplier: 1.36,
    waveSpacingSec: 1.56,
    allowChromaticLocks: true,
    allowMovingNodes: true,
    complexity: 4,
  },
  {
    id: 5,
    name: 'Celestial Zenith',
    subtitle: 'Tri-Wall Gauntlet of the Lower Observatory',
    obstacleBadge: 'Tri-Wall Gauntlet',
    briefingNote:
      'High-tempo Tri-Wall locks and drifting charges. Grab descending pearl-gold Aegis Relics for 10s invincibility!',
    scrollMultiplier: 1.54,
    distanceMultiplier: 1.46,
    waveSpacingSec: 1.44,
    allowChromaticLocks: true,
    allowMovingNodes: true,
    complexity: 5,
  },
  {
    id: 6,
    name: 'Solstice Corridor',
    subtitle: 'Staggered Monolith Passages & Diagonal Breaches',
    obstacleBadge: 'Staggered Corridors',
    briefingNote:
      'Staggered left-to-right Obsidian corridors pair with offset Chromatic Locks—sweep smoothly across lanes.',
    scrollMultiplier: 1.57,
    distanceMultiplier: 1.5,
    waveSpacingSec: 1.42,
    allowChromaticLocks: true,
    allowMovingNodes: true,
    complexity: 6,
  },
  {
    id: 7,
    name: 'Equinox Vault',
    subtitle: 'Alternating Twin-Monolith Pinch Gates',
    obstacleBadge: 'Twin-Monolith Gates',
    briefingNote:
      'Tight flank monolith gates funnel your cores through center-lane Chromatic Locks—time each Pulse cleanly.',
    scrollMultiplier: 1.6,
    distanceMultiplier: 1.54,
    waveSpacingSec: 1.4,
    allowChromaticLocks: true,
    allowMovingNodes: true,
    complexity: 7,
  },
  {
    id: 8,
    name: 'Amber Colonnade',
    subtitle: 'Cascading Solar & Violet Prism Columns',
    obstacleBadge: 'Prism Cascades',
    briefingNote:
      'Stepped three-tier prism cascades descend across all lanes—align your Solar Core early and chain shatters.',
    scrollMultiplier: 1.63,
    distanceMultiplier: 1.58,
    waveSpacingSec: 1.38,
    allowChromaticLocks: true,
    allowMovingNodes: true,
    complexity: 8,
  },
  {
    id: 9,
    name: 'Emerald Cloister',
    subtitle: 'Sweep Drifting Charge Nodes & Lunar Locks',
    obstacleBadge: 'Lunar Lock Alleys',
    briefingNote:
      'Interlocking Lunar Prism Locks and side-drifting Charge Nodes reward disciplined quarter-turn adjustments.',
    scrollMultiplier: 1.66,
    distanceMultiplier: 1.62,
    waveSpacingSec: 1.36,
    allowChromaticLocks: true,
    allowMovingNodes: true,
    complexity: 9,
  },
  {
    id: 10,
    name: 'Brass Astrolabe Hall',
    subtitle: 'Diagonal Chromatic Cross-Lock Chambers',
    obstacleBadge: 'Chromatic Cross-Locks',
    briefingNote:
      'Diagonal Solar and Lunar cross-locks demand brisk orbital rotation and decisive dual-core alignment.',
    scrollMultiplier: 1.69,
    distanceMultiplier: 1.66,
    waveSpacingSec: 1.34,
    allowChromaticLocks: true,
    allowMovingNodes: true,
    complexity: 10,
  },
  {
    id: 11,
    name: 'Parallax Arcade',
    subtitle: 'Leading Shots Through Shifting Drift Lanes',
    obstacleBadge: 'Drifting Prism Alley',
    briefingNote:
      'Charge Nodes weave swiftly between staggered barriers—anticipate their horizontal drift before firing.',
    scrollMultiplier: 1.72,
    distanceMultiplier: 1.7,
    waveSpacingSec: 1.32,
    allowChromaticLocks: true,
    allowMovingNodes: true,
    complexity: 11,
  },
  {
    id: 12,
    name: 'Solar Meridian',
    subtitle: 'Rhythmic Back-to-Back Pulse Alleys',
    obstacleBadge: 'Rhythmic Pulse Alley',
    briefingNote:
      'Consecutive center prism breaches arrive on a steady beat—harvest every Charge Node to maintain momentum.',
    scrollMultiplier: 1.74,
    distanceMultiplier: 1.74,
    waveSpacingSec: 1.3,
    allowChromaticLocks: true,
    allowMovingNodes: true,
    complexity: 12,
  },
  {
    id: 13,
    name: 'Lunar Apogee',
    subtitle: 'Inverted Chromatic Phase-Flip Sequences',
    obstacleBadge: 'Twin-Flip Locks',
    briefingNote:
      'Paired opposite-color locks stack closely in center lane—tap Flip (Shift) right after shattering the lead lock.',
    scrollMultiplier: 1.76,
    distanceMultiplier: 1.78,
    waveSpacingSec: 1.28,
    allowChromaticLocks: true,
    allowMovingNodes: true,
    complexity: 13,
  },
  {
    id: 14,
    name: 'Refraction Atrium',
    subtitle: 'Synchronized Dual-Lane Crystal Splitting',
    obstacleBadge: 'Split-Beam Gauntlet',
    briefingNote:
      'Straddle central Obsidian Monoliths while breaking left and right Chromatic Locks in a single Harmonic Pulse.',
    scrollMultiplier: 1.78,
    distanceMultiplier: 1.81,
    waveSpacingSec: 1.26,
    allowChromaticLocks: true,
    allowMovingNodes: true,
    complexity: 14,
  },
  {
    id: 15,
    name: 'Obsidian Causeway',
    subtitle: 'Precision Reflex Monolith Slaloms',
    obstacleBadge: 'Monolith Slalom',
    briefingNote:
      'Dense staggered Obsidian Monolith pinches test pure orbital dodging between high-value crystal windows.',
    scrollMultiplier: 1.8,
    distanceMultiplier: 1.84,
    waveSpacingSec: 1.25,
    allowChromaticLocks: true,
    allowMovingNodes: true,
    complexity: 15,
  },
  {
    id: 16,
    name: 'Aether Conduit',
    subtitle: 'High-Tempo Charge-Sprint Gauntlets',
    obstacleBadge: 'Charge-Sprint Alley',
    briefingNote:
      'Rapid Octahedron Charge Node chains lead straight into twin-lock walls—build a 5x Focus Streak for huge points!',
    scrollMultiplier: 1.82,
    distanceMultiplier: 1.87,
    waveSpacingSec: 1.23,
    allowChromaticLocks: true,
    allowMovingNodes: true,
    complexity: 16,
  },
  {
    id: 17,
    name: 'Helios Gallery',
    subtitle: 'Cross-Locked Chambers & Offset Flips',
    obstacleBadge: 'Cross-Lock Duels',
    briefingNote:
      'Alternating diagonal cross-locks and inverted twin gates reward crisp Phase Flips and calm spatial focus.',
    scrollMultiplier: 1.84,
    distanceMultiplier: 1.9,
    waveSpacingSec: 1.22,
    allowChromaticLocks: true,
    allowMovingNodes: true,
    complexity: 17,
  },
  {
    id: 18,
    name: 'Umbra Observatory',
    subtitle: 'Narrow Shadow Pinch & Keyed Breaches',
    obstacleBadge: 'Shadow Pinch Trials',
    briefingNote:
      'Flanking Obsidian Monoliths frame single-lane Solar and Lunar keys—watch the top telegraphs to pre-align!',
    scrollMultiplier: 1.86,
    distanceMultiplier: 1.93,
    waveSpacingSec: 1.2,
    allowChromaticLocks: true,
    allowMovingNodes: true,
    complexity: 18,
  },
  {
    id: 19,
    name: 'Crystalline Nave',
    subtitle: 'Multi-Tier Prism Cascade Walls',
    obstacleBadge: 'Cascade Tri-Walls',
    briefingNote:
      'Three-step prism cascades blend into full-width Tri-Walls—conserve charges and strike with both cores.',
    scrollMultiplier: 1.88,
    distanceMultiplier: 1.96,
    waveSpacingSec: 1.19,
    allowChromaticLocks: true,
    allowMovingNodes: true,
    complexity: 19,
  },
  {
    id: 20,
    name: 'Ecliptic Crossing',
    subtitle: 'Rapid Horizontal & Center Axis Shifts',
    obstacleBadge: 'Cross-Axis Locks',
    briefingNote:
      'Upper Observatory speed engages! Alternate smoothly between vertical pinches and horizontal twin-core straddles.',
    scrollMultiplier: 1.9,
    distanceMultiplier: 1.99,
    waveSpacingSec: 1.18,
    allowChromaticLocks: true,
    allowMovingNodes: true,
    complexity: 20,
  },
  {
    id: 21,
    name: 'Starlight Basilica',
    subtitle: 'Mirrored Chromatic Twin-Lock Corridors',
    obstacleBadge: 'Mirror-Lock Corridor',
    briefingNote:
      'Mirrored Solar/Lunar lock pairs alternate rapidly—stay centered on rhythm and intercept every Aegis Relic.',
    scrollMultiplier: 1.92,
    distanceMultiplier: 2.02,
    waveSpacingSec: 1.17,
    allowChromaticLocks: true,
    allowMovingNodes: true,
    complexity: 21,
  },
  {
    id: 22,
    name: 'Chronos Rotunda',
    subtitle: 'High-Cadence Tempo Shift Waves',
    obstacleBadge: 'Tempo Shift Waves',
    briefingNote:
      'Tight wave cadence shifts rapidly between monolith slaloms, Pulse alleys, and Chromatic cross-locks.',
    scrollMultiplier: 1.94,
    distanceMultiplier: 2.05,
    waveSpacingSec: 1.16,
    allowChromaticLocks: true,
    allowMovingNodes: true,
    complexity: 22,
  },
  {
    id: 23,
    name: 'Astral Crucible',
    subtitle: 'Relentless Chromatic Lock & Sprint Gauntlet',
    obstacleBadge: 'Grand Lock Gauntlet',
    briefingNote:
      'Peak chromatic density paired with drifting Charge Nodes—touch pearl-gold Aegis Relics for 10s fearless runs!',
    scrollMultiplier: 1.95,
    distanceMultiplier: 2.08,
    waveSpacingSec: 1.15,
    allowChromaticLocks: true,
    allowMovingNodes: true,
    complexity: 23,
  },
  {
    id: 24,
    name: 'Sovereign Orrery',
    subtitle: 'High-Velocity Observatory Prism Cascades',
    obstacleBadge: 'Velocity Cascades',
    briefingNote:
      'Fast cascading prism staircases and twin-flip corridors test mastery of every Astrolabe maneuver.',
    scrollMultiplier: 1.97,
    distanceMultiplier: 2.11,
    waveSpacingSec: 1.14,
    allowChromaticLocks: true,
    allowMovingNodes: true,
    complexity: 24,
  },
  {
    id: 25,
    name: 'Apex Observatory',
    subtitle: 'Final Zenith Trial of All 25 Sectors',
    obstacleBadge: 'Zenith Final Trial',
    briefingNote:
      'The ultimate Astral Observatory gauntlet unifying all 15 wave formations at peak fair cadence. Clear to achieve Campaign Victory!',
    scrollMultiplier: 1.98,
    distanceMultiplier: 2.15,
    waveSpacingSec: 1.12,
    allowChromaticLocks: true,
    allowMovingNodes: true,
    complexity: 25,
  },
];

export const BASE_CORRIDOR_WIDTH = 460;
export const CORRIDOR_LEFT_X = 458;
export const CORRIDOR_RIGHT_X = 918;
export const RING_ANCHOR_X_RATIO = 0.5;
export const RING_ANCHOR_Y_RATIO = 0.76;
export const CORE_COLLISION_RADIUS = 18;
export const STORAGE_KEY = 'prism_orbit_save_v1';
export const HISTORY_STORAGE_KEY = 'prism_orbit_history_v1';
