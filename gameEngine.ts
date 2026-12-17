import {
  BASE_CORRIDOR_WIDTH,
  CORE_COLLISION_RADIUS,
  getConfig,
  HISTORY_STORAGE_KEY,
  RING_ANCHOR_X_RATIO,
  RING_ANCHOR_Y_RATIO,
  SECTORS,
  STORAGE_KEY,
  THEME,
  TOTAL_SECTORS,
} from './constants';

export type CoreKind = 'solar' | 'lunar';

export type RunMode = 'campaign' | 'sector_infinite' | 'chromatic_infinite';

export type RunOutcome = 'VICTORY' | 'CLEARED' | 'GAME OVER' | 'ENDED';

export interface GameRunRecord {
  id: string;
  runNumber: number;
  timestamp: number;
  mode: RunMode;
  sector: number | 'Chromatic ∞';
  sectorName: string;
  score: number;
  maxStreak: number;
  distance: number;
  progressPct: number;
  infiniteLevel: number;
  shatteredCount: number;
  outcome: RunOutcome;
}

export type ObstacleKind =
  | 'obsidian_monolith'
  | 'violet_prism_gate'
  | 'solar_prism_lock'
  | 'lunar_prism_lock'
  | 'charge_octahedron'
  | 'aegis_relic';

export interface PlayfieldLayout {
  width: number;
  height: number;
  corridorLeft: number;
  corridorRight: number;
  corridorWidth: number;
  centerX: number;
  ringAnchorY: number;
  orbitRadius: number;
  coreRadius: number;
  scale: number; // horizontal/entity scale relative to baseline 460px corridor
  verticalScale: number; // vertical reaction/spacing scale relative to baseline 720px playfield
  isPortrait: boolean;
}

/**
 * Computes responsive corridor bounds, Astrolabe Ring geometry, and entity scale
 * for any viewport aspect ratio (desktop widescreen, tablet, portrait phone, short landscape phone)
 * while preserving the tight ring-to-corridor proportion and avoiding HUD / touch button overlap.
 */
export function computePlayfieldLayout(
  rawWidth: number,
  rawHeight: number,
  showTouchControls: boolean,
): PlayfieldLayout {
  const width = Math.max(260, Math.round(rawWidth));
  const height = Math.max(200, Math.round(rawHeight));
  const isPortrait = width < height;
  const baseOrbit = getConfig('orbitRadius') as number;
  const orbitToCorridorRatio = baseOrbit / BASE_CORRIDOR_WIDTH;

  let corridorWidth: number;
  if (isPortrait) {
    // Portrait phone or tablet: tight rail margins on narrow phones, proportional scaling on large tablets
    const sideMargin =
      width < 380 ? 8 : width < 520 ? 14 : Math.round(width * 0.08);
    const maxPortraitCorridor =
      width >= 680 ? Math.min(620, Math.round(height * 0.56)) : 480;
    corridorWidth = Math.min(
      maxPortraitCorridor,
      Math.max(220, width - sideMargin * 2),
    );
  } else {
    // Landscape desktop, tablet, or short landscape phone (e.g. 844x390, 640x360)
    // Reserve right-side clearance for Pulse/Flip buttons when touch controls are active
    const touchSideBudget = showTouchControls
      ? Math.min(340, Math.max(210, Math.round(width * 0.36)))
      : Math.min(120, Math.max(56, Math.round(width * 0.08)));
    const maxByWidth = Math.max(212, width - touchSideBudget);
    // Keep ring diameter comfortable relative to viewport height
    const maxByHeight = Math.max(212, Math.round(height * 0.92));
    const desktopMax = Math.min(
      640,
      Math.max(460, Math.round(Math.min(width * 0.52, height * 0.72))),
    );
    corridorWidth = Math.min(desktopMax, maxByWidth, maxByHeight);
  }

  const scale = corridorWidth / BASE_CORRIDOR_WIDTH;
  const verticalScale = Math.max(0.52, Math.min(1.28, height / 700));
  const centerX = width * RING_ANCHOR_X_RATIO;
  const corridorLeft = Math.round(centerX - corridorWidth * 0.5);
  const corridorRight = Math.round(centerX + corridorWidth * 0.5);
  const orbitRadius = Math.max(46, corridorWidth * orbitToCorridorRatio);
  const coreRadius = Math.max(9.5, CORE_COLLISION_RADIUS * scale);

  // Bottom clearance: on portrait touch screens, lift ring cleanly above right-thumb Pulse/Flip buttons
  const bottomMargin =
    isPortrait && showTouchControls
      ? Math.min(122, Math.max(88, Math.round(height * 0.165)))
      : Math.max(12, Math.round(28 * verticalScale));

  const targetAnchorRatio =
    isPortrait && showTouchControls ? 0.71 : RING_ANCHOR_Y_RATIO;
  const maxSafeY = Math.max(
    orbitRadius + coreRadius + 36,
    height - orbitRadius - coreRadius - bottomMargin,
  );
  const minSafeY = Math.min(
    maxSafeY,
    orbitRadius + coreRadius + Math.max(42, height * 0.26),
  );
  const ringAnchorY = Math.max(
    minSafeY,
    Math.min(height * targetAnchorRatio, maxSafeY),
  );

  return {
    width,
    height,
    corridorLeft,
    corridorRight,
    corridorWidth,
    centerX,
    ringAnchorY,
    orbitRadius,
    coreRadius,
    scale,
    verticalScale,
    isPortrait,
  };
}

export interface Obstacle {
  id: number;
  kind: ObstacleKind;
  x: number; // top-left X
  y: number; // top-left Y
  width: number;
  height: number;
  baseX: number;
  bobAmp: number;
  bobFreq: number;
  bobPhase: number;
  telegraphTimer: number;
  deflectFlash: number;
  aegisDeflectCooldown: number;
  shattered: boolean;
}

export interface HarmonicBolt {
  id: number;
  kind: CoreKind;
  x: number; // center X
  y: number; // center Y
  vy: number; // negative (fires straight upward)
  width: number; // narrow horizontal thickness
  height: number; // elongated vertical length
  empowered: boolean;
  alive: boolean;
}

export interface ShardParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  angle: number;
  vAngle: number;
  color: string;
  glowColor: string;
  alpha: number;
  life: number;
  maxLife: number;
  shape: 'shard' | 'spark' | 'ring';
}

export interface FloatingCallout {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface TrailPoint {
  x: number;
  y: number;
  age: number;
}

export interface SaveProgress {
  unlockedSector: number;
  endlessUnlocked: boolean;
  bestCampaignScore: number;
  bestEndlessScore: number;
  bestEndlessDistance: number;
  bestChromaticLevel: number;
  bestStreak: number;
  sectorBestScores: Record<number, number>;
  sectorInfiniteBestScores: Record<number, number>;
  sectorInfiniteBestLevels: Record<number, number>;
  reducedShake: boolean;
}

export const DEFAULT_SAVE: SaveProgress = {
  unlockedSector: 1,
  endlessUnlocked: true,
  bestCampaignScore: 0,
  bestEndlessScore: 0,
  bestEndlessDistance: 0,
  bestChromaticLevel: 0,
  bestStreak: 0,
  sectorBestScores: {},
  sectorInfiniteBestScores: {},
  sectorInfiniteBestLevels: {},
  reducedShake: false,
};

export function loadSaveProgress(): SaveProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {...DEFAULT_SAVE};
    const parsed = JSON.parse(raw) as Partial<SaveProgress>;
    return {
      unlockedSector: Math.max(
        1,
        Math.min(TOTAL_SECTORS, Number(parsed.unlockedSector) || 1),
      ),
      endlessUnlocked: true,
      bestCampaignScore: Math.max(0, Number(parsed.bestCampaignScore) || 0),
      bestEndlessScore: Math.max(0, Number(parsed.bestEndlessScore) || 0),
      bestEndlessDistance: Math.max(
        0,
        Number(parsed.bestEndlessDistance) || 0,
      ),
      bestChromaticLevel: Math.max(0, Number(parsed.bestChromaticLevel) || 0),
      bestStreak: Math.max(0, Number(parsed.bestStreak) || 0),
      sectorBestScores:
        parsed.sectorBestScores && typeof parsed.sectorBestScores === 'object'
          ? parsed.sectorBestScores
          : {},
      sectorInfiniteBestScores:
        parsed.sectorInfiniteBestScores &&
        typeof parsed.sectorInfiniteBestScores === 'object'
          ? parsed.sectorInfiniteBestScores
          : {},
      sectorInfiniteBestLevels:
        parsed.sectorInfiniteBestLevels &&
        typeof parsed.sectorInfiniteBestLevels === 'object'
          ? parsed.sectorInfiniteBestLevels
          : {},
      reducedShake: Boolean(parsed.reducedShake),
    };
  } catch {
    return {...DEFAULT_SAVE};
  }
}

export function loadGameHistory(): GameRunRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: GameRunRecord[] = [];
    for (let i = 0; i < parsed.length; i++) {
      const item = parsed[i];
      if (!item || typeof item !== 'object') continue;
      const mode: RunMode =
        item.mode === 'sector_infinite' || item.mode === 'chromatic_infinite'
          ? item.mode
          : 'campaign';
      const outcome: RunOutcome =
        item.outcome === 'VICTORY' ||
        item.outcome === 'CLEARED' ||
        item.outcome === 'GAME OVER' ||
        item.outcome === 'ENDED'
          ? item.outcome
          : 'GAME OVER';
      const sectorVal: number | 'Chromatic ∞' =
        item.sector === 'Chromatic ∞'
          ? 'Chromatic ∞'
          : Math.max(1, Math.min(TOTAL_SECTORS, Number(item.sector) || 1));
      valid.push({
        id:
          typeof item.id === 'string' && item.id.length > 0
            ? item.id
            : `run_${Number(item.timestamp) || Date.now()}_${i}`,
        runNumber: Math.max(1, Number(item.runNumber) || i + 1),
        timestamp: Number(item.timestamp) || Date.now(),
        mode,
        sector: sectorVal,
        sectorName:
          typeof item.sectorName === 'string' && item.sectorName.length > 0
            ? item.sectorName
            : sectorVal === 'Chromatic ∞'
              ? 'Infinite Chromatic'
              : getSectorDef(sectorVal).name,
        score: Math.max(0, Math.round(Number(item.score) || 0)),
        maxStreak: Math.max(0, Math.round(Number(item.maxStreak) || 0)),
        distance: Math.max(0, Math.round(Number(item.distance) || 0)),
        progressPct: Math.max(
          0,
          Math.min(100, Math.round(Number(item.progressPct) || 0)),
        ),
        infiniteLevel: Math.max(0, Math.round(Number(item.infiniteLevel) || 0)),
        shatteredCount: Math.max(
          0,
          Math.round(Number(item.shatteredCount) || 0),
        ),
        outcome,
      });
    }
    return valid;
  } catch {
    return [];
  }
}

export function persistGameHistory(records: GameRunRecord[]): void {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota / private-browsing failures
  }
}

export function appendGameRunRecord(
  existing: GameRunRecord[],
  draft: Omit<GameRunRecord, 'runNumber'>,
): GameRunRecord[] {
  // Deduplicate strictly by unique run id so a single run is never logged twice
  if (existing.some((r) => r.id === draft.id)) {
    return existing;
  }
  const maxRunNum = existing.reduce((acc, r) => Math.max(acc, r.runNumber), 0);
  const entry: GameRunRecord = {
    ...draft,
    runNumber: maxRunNum + 1,
  };
  const next = [...existing, entry];
  persistGameHistory(next);
  return next;
}

export function createRunId(): string {
  return `run_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function persistSaveProgress(data: SaveProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota / private-browsing failures
  }
}

// Pentatonic F-minor frequencies for ascending harmonic shatter chimes
export const HARMONIC_CHIME_NOTES = [
  349.23, // F4
  415.3, // Ab4
  466.16, // Bb4
  523.25, // C5
  622.25, // Eb5
  698.46, // F5
  830.61, // Ab5
  932.33, // Bb5
  1046.5, // C6
];

let nextEntityId = 1;
export function allocId(): number {
  nextEntityId += 1;
  return nextEntityId;
}

export function getObstacleAspectRatio(kind: ObstacleKind): number {
  switch (kind) {
    case 'obsidian_monolith':
      return getConfig('assetObsidianMonolithAspectRatio') as number;
    case 'violet_prism_gate':
      return getConfig('assetVioletGateAspectRatio') as number;
    case 'solar_prism_lock':
      return getConfig('assetSolarLockAspectRatio') as number;
    case 'lunar_prism_lock':
      return getConfig('assetLunarLockAspectRatio') as number;
    case 'charge_octahedron':
      return getConfig('assetChargeNodeAspectRatio') as number;
    case 'aegis_relic':
      return getConfig('assetAegisRelicAspectRatio') as number;
  }
}

/**
 * Creates a descending obstacle or collectible in the vertical astral corridor.
 * - Barrier beams (Monolith, Violet Gate, Solar/Lunar Locks) span horizontally (`span` = width)
 *   and derive their vertical thickness directly from the source sprite aspect ratio so
 *   rotating by +Math.PI/2 produces zero aspect distortion.
 * - Octahedron Charge Nodes and Aegis Relics stay upright (`span` = height, width derived from aspect ratio).
 */
export function createObstacle(
  kind: ObstacleKind,
  x: number,
  y: number,
  span: number,
  bobAmp = 0,
  bobFreq = 1.6,
): Obstacle {
  const aspect = getObstacleAspectRatio(kind);
  let width: number;
  let height: number;

  if (kind === 'charge_octahedron' || kind === 'aegis_relic') {
    height = Math.max(28, Math.round(span));
    width = Math.max(24, Math.round(height * aspect));
  } else {
    width = Math.max(44, Math.round(span));
    // Source sprites are vertical beams (width/height < 1); rotated 90 deg, thickness = width * aspect
    height = Math.max(18, Math.round(width * aspect));
  }

  return {
    id: allocId(),
    kind,
    x,
    y,
    width,
    height,
    baseX: x,
    bobAmp,
    bobFreq,
    bobPhase: Math.random() * Math.PI * 2,
    telegraphTimer: 0.45,
    deflectFlash: 0,
    aegisDeflectCooldown: 0,
    shattered: false,
  };
}

export function createAegisDeflectSparks(
  x: number,
  y: number,
): ShardParticle[] {
  const out: ShardParticle[] = [];
  out.push({
    x,
    y,
    vx: 0,
    vy: 0,
    size: 14,
    angle: 0,
    vAngle: 0,
    color: THEME.aegisGold,
    glowColor: THEME.aegisPearl,
    alpha: 0.9,
    life: 0,
    maxLife: 0.24,
    shape: 'ring',
  });
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
    const speed = 120 + Math.random() * 240;
    out.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 4 + Math.random() * 6,
      angle: Math.random() * Math.PI * 2,
      vAngle: (Math.random() - 0.5) * 10,
      color: i % 2 === 0 ? THEME.aegisGold : THEME.aegisPearl,
      glowColor: '#ffffff',
      alpha: 1,
      life: 0,
      maxLife: 0.26 + Math.random() * 0.18,
      shape: i % 3 === 0 ? 'shard' : 'spark',
    });
  }
  return out;
}

export function createShatterParticles(
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  glowColor: string,
  count: number,
): ShardParticle[] {
  const out: ShardParticle[] = [];
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;

  // Expanding shockwave ring
  out.push({
    x: cx,
    y: cy,
    vx: 0,
    vy: 0,
    size: Math.max(w, h) * 0.24,
    angle: 0,
    vAngle: 0,
    color: glowColor,
    glowColor,
    alpha: 0.9,
    life: 0,
    maxLife: 0.34,
    shape: 'ring',
  });

  for (let i = 0; i < count; i++) {
    const px = x + Math.random() * w;
    const py = y + Math.random() * h;
    // Burst radially with upward recoil momentum from upward Harmonic Bolts
    const spreadAngle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.25;
    const speed = 150 + Math.random() * 420;
    out.push({
      x: px,
      y: py,
      vx: Math.cos(spreadAngle) * speed + (Math.random() - 0.5) * 140,
      vy: Math.sin(spreadAngle) * speed - 120,
      size: 5 + Math.random() * 11,
      angle: Math.random() * Math.PI * 2,
      vAngle: (Math.random() - 0.5) * 12,
      color: i % 3 === 0 ? glowColor : color,
      glowColor,
      alpha: 1,
      life: 0,
      maxLife: 0.42 + Math.random() * 0.36,
      shape: i % 4 === 0 ? 'spark' : 'shard',
    });
  }
  return out;
}

export function createDeflectSparks(
  x: number,
  y: number,
  color: string,
): ShardParticle[] {
  const out: ShardParticle[] = [];
  for (let i = 0; i < 8; i++) {
    // Bounce downward off the bottom face of descending monoliths / mismatched locks
    const angle = Math.PI / 2 + (Math.random() - 0.5) * 1.8;
    const speed = 130 + Math.random() * 250;
    out.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 4 + Math.random() * 6,
      angle: 0,
      vAngle: 8,
      color,
      glowColor: '#ffffff',
      alpha: 1,
      life: 0,
      maxLife: 0.22 + Math.random() * 0.16,
      shape: 'spark',
    });
  }
  return out;
}

export function getSectorDef(sectorNum: number) {
  const idx = Math.max(0, Math.min(SECTORS.length - 1, sectorNum - 1));
  return SECTORS[idx];
}

/**
 * Generates mathematically verified, fair, rhythmically exciting top-to-bottom waves
 * tailored to the live responsive PlayfieldLayout, sector, runMode, and player charge economy.
 * - `campaign`: Sector 1..5 waves advancing to 100%.
 * - `sector_infinite`: Faithful to the chosen sector's exact obstacle suite & wave identity,
 *   escalating cleanly across LVL 1 -> infinity.
 * - `chromatic_infinite`: EVERY destructible barrier is strictly color-locked
 *   (`solar_prism_lock` or `lunar_prism_lock` — zero Violet Gates).
 */
export function spawnWave(
  spawnY: number,
  layout: PlayfieldLayout,
  sectorNum: number,
  runMode: RunMode,
  waveIndex: number,
  currentCharges: number,
): Obstacle[] {
  const items: Obstacle[] = [];
  const {
    corridorLeft,
    corridorRight,
    corridorWidth,
    centerX,
    orbitRadius: orbitR,
    coreRadius,
    scale,
    verticalScale,
  } = layout;

  const isChromaticOnly = runMode === 'chromatic_infinite';
  const sector = getSectorDef(isChromaticOnly ? TOTAL_SECTORS : sectorNum);
  const allowLocks = isChromaticOnly || sector.allowChromaticLocks;
  const allowBob = isChromaticOnly || sector.allowMovingNodes;
  const chargeH = Math.max(
    32,
    Math.round((getConfig('assetChargeNodeHeight') as number) * 0.9 * scale),
  );
  const chargeW = Math.round(
    chargeH * (getConfig('assetChargeNodeAspectRatio') as number),
  );

  const gapUnit = (px: number) =>
    Math.max(Math.round(px * verticalScale), Math.round(px * scale * 0.85));
  const ringSpan = (orbitR + coreRadius) * 2;
  const barrierClearance = Math.round(32 * scale);
  const minRotateStep = Math.round(ringSpan * 0.94 + barrierClearance);
  const rowGap = (px: number) =>
    Math.max(
      Math.round(px * Math.max(verticalScale, scale)),
      minRotateStep,
    );
  const pad = Math.max(4, Math.round(6 * scale));

  // Dynamic safe horizontal geometry scaled proportionally to the responsive orbitRadius & corridorWidth
  const centerStraddleW = Math.max(
    Math.round(52 * scale),
    Math.min(
      Math.round(132 * scale),
      Math.round((orbitR - coreRadius - 18 * scale) * 2),
    ),
  );
  const pinchGapHalf = Math.max(
    Math.round(42 * scale),
    Math.round(coreRadius + 38 * scale),
  );
  const leftPinchW = Math.max(
    Math.round(56 * scale),
    Math.round(centerX - pinchGapHalf - corridorLeft),
  );
  const rightPinchX = Math.round(centerX + pinchGapHalf);
  const rightPinchW = Math.max(
    Math.round(56 * scale),
    Math.round(corridorRight - rightPinchX),
  );

  // Horizontal lane centers when the Astrolabe Ring is horizontal (Solar Left, Lunar Right)
  const leftOrbitX = Math.max(
    corridorLeft + Math.round(44 * scale),
    centerX - orbitR,
  );
  const rightOrbitX = Math.min(
    corridorRight - Math.round(44 * scale),
    centerX + orbitR,
  );

  // Strict Infinite Chromatic resolver: NEVER returns violet_prism_gate when chromatic_infinite
  const pickGateKind = (prefer: 'violet' | 'solar' | 'lunar'): ObstacleKind => {
    if (isChromaticOnly) {
      if (prefer === 'solar') return 'solar_prism_lock';
      if (prefer === 'lunar') return 'lunar_prism_lock';
      return waveIndex % 2 === 0 ? 'solar_prism_lock' : 'lunar_prism_lock';
    }
    if (!allowLocks) return 'violet_prism_gate';
    if (prefer === 'solar') return 'solar_prism_lock';
    if (prefer === 'lunar') return 'lunar_prism_lock';
    return 'violet_prism_gate';
  };

  // Preserve distinct sector identities across all 25 Sectors (Campaign & Per-Sector Infinite)
  let patternPool: number[];
  if (isChromaticOnly) {
    patternPool = [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  } else if (sectorNum === 1) {
    patternPool = [0, 1, 2, 3, 4];
  } else if (sectorNum === 2) {
    patternPool = [0, 1, 2, 5, 6, 7, 4];
  } else if (sectorNum === 3) {
    patternPool = [0, 1, 2, 3, 5, 6, 9];
  } else if (sectorNum === 4) {
    patternPool = [0, 1, 2, 5, 6, 7, 8, 9];
  } else if (sectorNum === 5) {
    patternPool = [0, 1, 2, 3, 5, 6, 7, 8, 9];
  } else if (sectorNum <= 8) {
    // Sectors 6-8: Staggered corridors, Twin-Monolith gates, Prism cascades
    patternPool = [0, 1, 2, 5, 6, 8, 10, 14];
  } else if (sectorNum <= 11) {
    // Sectors 9-11: Lunar/Solar alleys, Chromatic Cross-Locks, Drifting Prism Alleys
    patternPool = [1, 2, 5, 6, 7, 9, 10, 11, 14];
  } else if (sectorNum <= 14) {
    // Sectors 12-14: Rhythmic Pulse Alleys, Double Phase-Flips, Split-Beam Gauntlets
    patternPool = [0, 1, 5, 6, 7, 8, 11, 12, 13];
  } else if (sectorNum <= 17) {
    // Sectors 15-17: Monolith Slaloms, Charge-Sprint Alleys, Cross-Lock Duels
    patternPool = [2, 4, 5, 7, 9, 10, 11, 12, 13];
  } else if (sectorNum <= 21) {
    // Sectors 18-21: Shadow Pinches, Cascade Tri-Walls, Cross-Axis & Mirror Locks
    patternPool = [0, 3, 5, 6, 7, 8, 10, 11, 12, 14];
  } else {
    // Sectors 22-25: Grand Observatory Mastery — all architectural formations unified
    patternPool = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  }

  // Signature opening wave for every sector so each of the 25 sections announces its identity
  const OPENING_PATTERNS: Record<number, number> = {
    1: 1, // Center Monolith + Left/Right Violet Gates
    2: 5, // Chromatic Twin Lock Pair
    3: 2, // Slalom Monoliths + Drifting Charge Node
    4: 7, // Alternating Chromatic Phase-Flip Duo
    5: 8, // Celestial Zenith Tri-Wall Lock
    6: 10, // Staggered Corridor & Diagonal Breach
    7: 0, // Twin-Monolith Pinch Gate
    8: 14, // Three-Step Prism Cascade
    9: 6, // Lunar Lock Alley + Drift Charge
    10: 11, // Diagonal Chromatic Cross-Lock
    11: 9, // Drifting Charge Harvest Corridor
    12: 12, // Rhythmic Pulse Alley
    13: 7, // Double Phase-Flip Lock Sequence
    14: 5, // Split-Beam Synchronized Twin Locks
    15: 4, // Obsidian Causeway Reflex Slalom
    16: 13, // Charge-Sprint Gauntlet
    17: 11, // Cross-Lock Duel
    18: 6, // Shadow Pinch Chromatic Breach
    19: 14, // Multi-Tier Cascade Wall
    20: 10, // Cross-Axis Staggered Corridor
    21: 5, // Mirror-Lock Twin Corridor
    22: 12, // Tempo Shift Pulse Alley
    23: 13, // Grand Lock & Charge-Sprint Gauntlet
    24: 14, // High-Velocity Prism Cascade
    25: 8, // Apex Observatory Zenith Tri-Wall
  };

  let pattern: number;
  if (isChromaticOnly && waveIndex === 0) {
    pattern = 5; // Immediate Solar Left / Lunar Right Chromatic Twin Lock introduction!
  } else if (!isChromaticOnly && sectorNum === 1 && waveIndex === 1) {
    pattern = 0; // Left & Right Monoliths + Center Violet Gate
  } else if (!isChromaticOnly && waveIndex === 0 && OPENING_PATTERNS[sectorNum] !== undefined) {
    pattern = OPENING_PATTERNS[sectorNum];
  } else {
    pattern =
      patternPool[
        (waveIndex * 3 + Math.floor(Math.random() * patternPool.length)) %
          patternPool.length
      ];
  }

  switch (pattern) {
    case 0: {
      // Center breach: Left & Right Obsidian Monoliths + Center Prism Gate / Chromatic Lock
      items.push(
        createObstacle('obsidian_monolith', corridorLeft, spawnY, leftPinchW),
      );
      items.push(
        createObstacle('obsidian_monolith', rightPinchX, spawnY, rightPinchW),
      );
      const gateW = Math.min(Math.round(134 * scale), pinchGapHalf * 2 - pad);
      items.push(
        createObstacle(
          pickGateKind(
            isChromaticOnly || sectorNum >= 7
              ? waveIndex % 2 === 0
                ? 'solar'
                : 'lunar'
              : 'violet',
          ),
          centerX - gateW * 0.5,
          spawnY - gapUnit(10),
          gateW,
        ),
      );
      if (waveIndex % 2 === 0 || currentCharges < 8) {
        items.push(
          createObstacle(
            'charge_octahedron',
            centerX - chargeW * 0.5,
            spawnY - gapUnit(135),
            chargeH,
          ),
        );
      }
      break;
    }

    case 1: {
      // Straddle challenge: Center Obsidian Monolith + Left & Right Gates (strictly Chromatic in Infinite)
      items.push(
        createObstacle(
          'obsidian_monolith',
          centerX - centerStraddleW * 0.5,
          spawnY,
          centerStraddleW,
        ),
      );
      const sideGateW = Math.round(120 * scale);
      const leftGateX = Math.max(
        corridorLeft + pad,
        Math.min(
          centerX - centerStraddleW * 0.5 - sideGateW - pad,
          leftOrbitX - sideGateW * 0.5,
        ),
      );
      const rightGateX = Math.min(
        corridorRight - sideGateW - pad,
        Math.max(
          centerX + centerStraddleW * 0.5 + pad,
          rightOrbitX - sideGateW * 0.5,
        ),
      );
      const solarLeft = waveIndex % 2 === 0;
      items.push(
        createObstacle(
          pickGateKind(
            isChromaticOnly ? (solarLeft ? 'solar' : 'lunar') : 'violet',
          ),
          leftGateX,
          spawnY - gapUnit(6),
          sideGateW,
        ),
      );
      items.push(
        createObstacle(
          pickGateKind(
            isChromaticOnly ? (solarLeft ? 'lunar' : 'solar') : 'violet',
          ),
          rightGateX,
          spawnY - gapUnit(6),
          sideGateW,
        ),
      );
      if (waveIndex === 0 || currentCharges < 9) {
        items.push(
          createObstacle(
            'charge_octahedron',
            (waveIndex % 2 === 0 ? leftOrbitX : rightOrbitX) - chargeW * 0.5,
            spawnY - gapUnit(135),
            chargeH,
          ),
        );
      }
      break;
    }

    case 2: {
      // Slalom: Left Monolith then staggered Right Monolith with drifting Charge Node between
      const flipOrder = waveIndex % 2 === 0;
      const firstX = flipOrder ? corridorLeft : rightPinchX;
      const firstW = flipOrder ? leftPinchW : rightPinchW;
      const secondX = flipOrder ? rightPinchX : corridorLeft;
      const secondW = flipOrder ? rightPinchW : leftPinchW;
      const slalomStep = rowGap(210);

      items.push(createObstacle('obsidian_monolith', firstX, spawnY, firstW));
      items.push(
        createObstacle(
          'obsidian_monolith',
          secondX,
          spawnY - slalomStep,
          secondW,
        ),
      );
      items.push(
        createObstacle(
          'charge_octahedron',
          centerX - chargeW * 0.5,
          spawnY - Math.round(slalomStep * 0.5),
          chargeH,
          allowBob ? Math.round(32 * scale) : 0,
          2.0,
        ),
      );
      break;
    }

    case 3: {
      // Full-width 3-segment Prism Wall (strictly alternating Solar/Lunar Chromatic Locks in Infinite!)
      const segGap = Math.max(3, Math.round(4 * scale));
      const segW = Math.floor((corridorWidth - pad * 2 - segGap * 2) / 3);
      const startSolar = waveIndex % 2 === 0;
      for (let i = 0; i < 3; i++) {
        const chromPref: 'solar' | 'lunar' =
          (i % 2 === 0) === startSolar ? 'solar' : 'lunar';
        items.push(
          createObstacle(
            pickGateKind(isChromaticOnly ? chromPref : 'violet'),
            corridorLeft + pad + i * (segW + segGap),
            spawnY,
            segW,
          ),
        );
      }
      if (currentCharges < 10) {
        items.push(
          createObstacle(
            'charge_octahedron',
            centerX - chargeW * 0.5,
            spawnY + gapUnit(82),
            chargeH,
          ),
        );
      }
      break;
    }

    case 4: {
      // Pure Reflex Pinch: Left & Right Monoliths followed by Center Monolith
      const pinchStep = rowGap(220);
      items.push(
        createObstacle('obsidian_monolith', corridorLeft, spawnY, leftPinchW),
      );
      items.push(
        createObstacle('obsidian_monolith', rightPinchX, spawnY, rightPinchW),
      );
      items.push(
        createObstacle(
          'obsidian_monolith',
          centerX - centerStraddleW * 0.5,
          spawnY - pinchStep,
          centerStraddleW,
        ),
      );
      const nodeLaneX = waveIndex % 2 === 0 ? leftOrbitX : rightOrbitX;
      items.push(
        createObstacle(
          'charge_octahedron',
          nodeLaneX - chargeW * 0.5,
          spawnY - pinchStep - gapUnit(5),
          chargeH,
        ),
      );
      break;
    }

    case 5: {
      // Chromatic Twin Lock Pair: Solar on left, Lunar on right (or inverted!) + Center Monolith
      const solarLeft = waveIndex % 2 === 0;
      const lockW = Math.round(126 * scale);
      const leftLockX = Math.max(
        corridorLeft + pad,
        Math.min(
          centerX - centerStraddleW * 0.5 - lockW - pad,
          leftOrbitX - lockW * 0.5,
        ),
      );
      const rightLockX = Math.min(
        corridorRight - lockW - pad,
        Math.max(
          centerX + centerStraddleW * 0.5 + pad,
          rightOrbitX - lockW * 0.5,
        ),
      );
      items.push(
        createObstacle(
          'obsidian_monolith',
          centerX - centerStraddleW * 0.5,
          spawnY,
          centerStraddleW,
        ),
      );
      items.push(
        createObstacle(
          pickGateKind(solarLeft ? 'solar' : 'lunar'),
          leftLockX,
          spawnY - gapUnit(6),
          lockW,
        ),
      );
      items.push(
        createObstacle(
          pickGateKind(solarLeft ? 'lunar' : 'solar'),
          rightLockX,
          spawnY - gapUnit(6),
          lockW,
        ),
      );
      break;
    }

    case 6: {
      // Center Chromatic Lock (Solar or Lunar) guarded by Left & Right Obsidian Monoliths
      const isSolar = sectorNum === 9 ? waveIndex % 2 === 1 : waveIndex % 2 === 0;
      items.push(
        createObstacle('obsidian_monolith', corridorLeft, spawnY, leftPinchW),
      );
      items.push(
        createObstacle('obsidian_monolith', rightPinchX, spawnY, rightPinchW),
      );
      const lockW = Math.min(Math.round(134 * scale), pinchGapHalf * 2 - pad);
      items.push(
        createObstacle(
          pickGateKind(isSolar ? 'solar' : 'lunar'),
          centerX - lockW * 0.5,
          spawnY - gapUnit(10),
          lockW,
        ),
      );
      items.push(
        createObstacle(
          'charge_octahedron',
          centerX - chargeW * 0.5,
          spawnY - gapUnit(145),
          chargeH,
          allowBob ? Math.round(24 * scale) : 0,
        ),
      );
      break;
    }

    case 7: {
      // Alternating Chromatic Duo: Two staggered center locks rewarding a crisp Phase Flip!
      const lockW = Math.min(Math.round(132 * scale), pinchGapHalf * 2 - pad);
      const firstSolar = waveIndex % 2 === 0;
      const duoStep = rowGap(215);
      items.push(
        createObstacle(
          pickGateKind(firstSolar ? 'solar' : 'lunar'),
          centerX - lockW * 0.5,
          spawnY,
          lockW,
        ),
      );
      items.push(
        createObstacle(
          pickGateKind(firstSolar ? 'lunar' : 'solar'),
          centerX - lockW * 0.5,
          spawnY - duoStep,
          lockW,
        ),
      );
      items.push(
        createObstacle('obsidian_monolith', corridorLeft, spawnY, leftPinchW),
      );
      items.push(
        createObstacle(
          'obsidian_monolith',
          rightPinchX,
          spawnY - duoStep,
          rightPinchW,
        ),
      );
      break;
    }

    case 8: {
      // Chromatic Tri-Wall: Solar, Middle (Violet in Campaign / Chromatic in Infinite), Lunar
      const segGap = Math.max(3, Math.round(4 * scale));
      const segW = Math.floor((corridorWidth - pad * 2 - segGap * 2) / 3);
      const invert = waveIndex % 2 === 1;
      items.push(
        createObstacle(
          pickGateKind(invert ? 'lunar' : 'solar'),
          corridorLeft + pad,
          spawnY,
          segW,
        ),
      );
      items.push(
        createObstacle(
          pickGateKind(
            isChromaticOnly ? (invert ? 'solar' : 'lunar') : 'violet',
          ),
          corridorLeft + pad + segW + segGap,
          spawnY,
          segW,
        ),
      );
      items.push(
        createObstacle(
          pickGateKind(invert ? 'solar' : 'lunar'),
          corridorLeft + pad + (segW + segGap) * 2,
          spawnY,
          segW,
        ),
      );
      items.push(
        createObstacle(
          'charge_octahedron',
          (invert ? leftOrbitX : rightOrbitX) - chargeW * 0.5,
          spawnY - gapUnit(135),
          chargeH,
          allowBob ? Math.round(32 * scale) : 0,
          2.2,
        ),
      );
      break;
    }

    case 10: {
      // Staggered Corridor & Diagonal Breach: Alternating flank Monolith + opposite Chromatic Lock
      const flip = waveIndex % 2 === 1;
      const lockW = Math.round(134 * scale);
      const leftLockX = Math.max(corridorLeft + pad, leftOrbitX - lockW * 0.5);
      const rightLockX = Math.min(
        corridorRight - lockW - pad,
        rightOrbitX - lockW * 0.5,
      );
      const diagStep = rowGap(215);

      // Row 1
      items.push(
        createObstacle(
          'obsidian_monolith',
          flip ? rightPinchX : corridorLeft,
          spawnY,
          flip ? rightPinchW : leftPinchW,
        ),
      );
      items.push(
        createObstacle(
          pickGateKind(flip ? 'solar' : 'lunar'),
          flip ? leftLockX : rightLockX,
          spawnY - gapUnit(6),
          lockW,
        ),
      );

      // Row 2 (staggered opposite diagonal)
      items.push(
        createObstacle(
          'obsidian_monolith',
          flip ? corridorLeft : rightPinchX,
          spawnY - diagStep,
          flip ? leftPinchW : rightPinchW,
        ),
      );
      items.push(
        createObstacle(
          pickGateKind(flip ? 'lunar' : 'solar'),
          flip ? rightLockX : leftLockX,
          spawnY - diagStep - gapUnit(6),
          lockW,
        ),
      );

      items.push(
        createObstacle(
          'charge_octahedron',
          centerX - chargeW * 0.5,
          spawnY - Math.round(diagStep * 0.5),
          chargeH,
          allowBob ? Math.round(22 * scale) : 0,
          2.1,
        ),
      );
      break;
    }

    case 11: {
      // Chromatic Cross-Locks: Offset Solar & Lunar orbital locks with central monolith divider
      const solarFirstLeft = waveIndex % 2 === 0;
      const lockW = Math.round(126 * scale);
      const leftLockX = Math.max(
        corridorLeft + pad,
        Math.min(
          centerX - centerStraddleW * 0.5 - lockW - pad,
          leftOrbitX - lockW * 0.5,
        ),
      );
      const rightLockX = Math.min(
        corridorRight - lockW - pad,
        Math.max(
          centerX + centerStraddleW * 0.5 + pad,
          rightOrbitX - lockW * 0.5,
        ),
      );
      const crossStep = Math.max(
        rowGap(155),
        Math.round((orbitR + coreRadius) * 1.62),
      );

      items.push(
        createObstacle(
          pickGateKind(solarFirstLeft ? 'solar' : 'lunar'),
          leftLockX,
          spawnY,
          lockW,
        ),
      );
      items.push(
        createObstacle(
          'obsidian_monolith',
          centerX - centerStraddleW * 0.5,
          spawnY - crossStep,
          centerStraddleW,
        ),
      );
      items.push(
        createObstacle(
          pickGateKind(solarFirstLeft ? 'lunar' : 'solar'),
          rightLockX,
          spawnY - crossStep * 2,
          lockW,
        ),
      );
      items.push(
        createObstacle(
          'charge_octahedron',
          (solarFirstLeft ? rightOrbitX : leftOrbitX) - chargeW * 0.5,
          spawnY - gapUnit(18),
          chargeH,
          allowBob ? Math.round(18 * scale) : 0,
          2.0,
        ),
      );
      break;
    }

    case 12: {
      // Rhythmic Pulse Alley: Twin consecutive center breaches with recharge node tucked between
      const lockW = Math.min(Math.round(134 * scale), pinchGapHalf * 2 - pad);
      const startSolar = waveIndex % 2 === 0;
      const pulseStep = rowGap(220);
      items.push(
        createObstacle('obsidian_monolith', corridorLeft, spawnY, leftPinchW),
      );
      items.push(
        createObstacle('obsidian_monolith', rightPinchX, spawnY, rightPinchW),
      );
      items.push(
        createObstacle(
          pickGateKind(startSolar ? 'solar' : 'lunar'),
          centerX - lockW * 0.5,
          spawnY - gapUnit(6),
          lockW,
        ),
      );
      items.push(
        createObstacle(
          'charge_octahedron',
          centerX - chargeW * 0.5,
          spawnY - Math.round(pulseStep * 0.5),
          chargeH,
        ),
      );
      items.push(
        createObstacle(
          'obsidian_monolith',
          corridorLeft,
          spawnY - pulseStep,
          leftPinchW,
        ),
      );
      items.push(
        createObstacle(
          'obsidian_monolith',
          rightPinchX,
          spawnY - pulseStep,
          rightPinchW,
        ),
      );
      items.push(
        createObstacle(
          pickGateKind(
            isChromaticOnly ? (startSolar ? 'lunar' : 'solar') : 'violet',
          ),
          centerX - lockW * 0.5,
          spawnY - pulseStep - gapUnit(6),
          lockW,
        ),
      );
      break;
    }

    case 13: {
      // Charge-Sprint Gauntlet: Dual drifting Charge Nodes fueling a Twin Chromatic Lock Wall
      const solarLeft = waveIndex % 2 === 0;
      const lockW = Math.round(126 * scale);
      const leftLockX = Math.max(
        corridorLeft + pad,
        Math.min(
          centerX - centerStraddleW * 0.5 - lockW - pad,
          leftOrbitX - lockW * 0.5,
        ),
      );
      const rightLockX = Math.min(
        corridorRight - lockW - pad,
        Math.max(
          centerX + centerStraddleW * 0.5 + pad,
          rightOrbitX - lockW * 0.5,
        ),
      );
      const sprintWallY = rowGap(210);
      items.push(
        createObstacle(
          'charge_octahedron',
          leftOrbitX - chargeW * 0.5,
          spawnY,
          chargeH,
          allowBob ? Math.round(18 * scale) : 0,
          2.2,
        ),
      );
      items.push(
        createObstacle(
          'charge_octahedron',
          rightOrbitX - chargeW * 0.5,
          spawnY - gapUnit(68),
          chargeH,
          allowBob ? Math.round(18 * scale) : 0,
          2.2,
        ),
      );
      items.push(
        createObstacle(
          'obsidian_monolith',
          centerX - centerStraddleW * 0.5,
          spawnY - sprintWallY,
          centerStraddleW,
        ),
      );
      items.push(
        createObstacle(
          pickGateKind(solarLeft ? 'solar' : 'lunar'),
          leftLockX,
          spawnY - sprintWallY - gapUnit(6),
          lockW,
        ),
      );
      items.push(
        createObstacle(
          pickGateKind(solarLeft ? 'lunar' : 'solar'),
          rightLockX,
          spawnY - sprintWallY - gapUnit(6),
          lockW,
        ),
      );
      break;
    }

    case 14: {
      // Prism Cascade Steps: 3-tier descending staircase of Solar/Violet/Lunar gates
      const segGap = Math.max(3, Math.round(4 * scale));
      const segW = Math.floor((corridorWidth - pad * 2 - segGap * 2) / 3);
      const leftToRight = waveIndex % 2 === 0;
      const colOrder = leftToRight ? [0, 1, 2] : [2, 1, 0];
      const kinds: Array<'solar' | 'violet' | 'lunar'> = leftToRight
        ? ['solar', isChromaticOnly ? 'lunar' : 'violet', 'lunar']
        : ['lunar', isChromaticOnly ? 'solar' : 'violet', 'solar'];
      const cascadeStep = Math.max(
        rowGap(175),
        Math.round((orbitR + coreRadius) * 1.55),
      );

      for (let step = 0; step < 3; step++) {
        const col = colOrder[step];
        items.push(
          createObstacle(
            pickGateKind(kinds[step]),
            corridorLeft + pad + col * (segW + segGap),
            spawnY - step * cascadeStep,
            segW,
          ),
        );
      }
      items.push(
        createObstacle(
          'charge_octahedron',
          (leftToRight ? rightOrbitX : leftOrbitX) - chargeW * 0.5,
          spawnY - gapUnit(12),
          chargeH,
          allowBob ? Math.round(16 * scale) : 0,
          2.0,
        ),
      );
      break;
    }

    default: {
      // High-focus Charge Harvest Corridor: Center Monolith + Dual Floating Charge Nodes + Trailing Gate/Lock
      const trailStep = rowGap(215);
      items.push(
        createObstacle(
          'obsidian_monolith',
          centerX - centerStraddleW * 0.5,
          spawnY,
          centerStraddleW,
        ),
      );
      items.push(
        createObstacle(
          'charge_octahedron',
          leftOrbitX - chargeW * 0.5,
          spawnY - gapUnit(14),
          chargeH,
          allowBob ? Math.round(16 * scale) : 0,
        ),
      );
      items.push(
        createObstacle(
          'charge_octahedron',
          rightOrbitX - chargeW * 0.5,
          spawnY - gapUnit(14),
          chargeH,
          allowBob ? Math.round(16 * scale) : 0,
        ),
      );
      const trailingW = Math.round(138 * scale);
      items.push(
        createObstacle(
          pickGateKind(
            isChromaticOnly
              ? waveIndex % 2 === 0
                ? 'solar'
                : 'lunar'
              : 'violet',
          ),
          centerX - trailingW * 0.5,
          spawnY - trailStep,
          trailingW,
        ),
      );
      break;
    }
  }

  // Emergency Charge Node injection if player is running low and wave had no node
  const hasNode = items.some((o) => o.kind === 'charge_octahedron');
  if (!hasNode && currentCharges <= 5) {
    items.push(
      createObstacle(
        'charge_octahedron',
        centerX - chargeW * 0.5,
        spawnY - gapUnit(145),
        chargeH,
      ),
    );
  }

  return items;
}

/**
 * Spawns a descending Aegis Invincibility Relic along a reachable orbital lane,
 * safely separated vertically from recently spawned barriers.
 */
export function spawnAegisRelic(
  layout: PlayfieldLayout,
  existingObstacles: Obstacle[],
): Obstacle {
  const {corridorLeft, corridorRight, centerX, orbitRadius, scale} = layout;
  const relicH = Math.max(
    34,
    Math.round((getConfig('assetAegisRelicHeight') as number) * scale),
  );
  const relicW = Math.round(
    relicH * (getConfig('assetAegisRelicAspectRatio') as number),
  );

  // Pick a reachable lane: left orbit, center, or right orbit
  const lanes = [
    Math.max(corridorLeft + relicW * 0.65, centerX - orbitRadius * 0.85),
    centerX,
    Math.min(corridorRight - relicW * 0.65, centerX + orbitRadius * 0.85),
  ];
  const laneX = lanes[Math.floor(Math.random() * lanes.length)];
  const x = Math.max(
    corridorLeft + 10,
    Math.min(corridorRight - relicW - 10, Math.round(laneX - relicW * 0.5)),
  );

  // Avoid spawning directly on top of another newly spawned obstacle near top edge
  let spawnY = -Math.round(78 * layout.verticalScale);
  const relicClearance = Math.max(
    130 * layout.verticalScale,
    (layout.orbitRadius + layout.coreRadius) * 1.15,
  );
  const hasTopCrowding = existingObstacles.some(
    (o) => !o.shattered && Math.abs(o.y - spawnY) < relicClearance,
  );
  if (hasTopCrowding) {
    spawnY -= Math.round(relicClearance);
  }

  return createObstacle(
    'aegis_relic',
    x,
    spawnY,
    relicH,
    Math.round(14 * scale),
    1.8,
  );
}

export function getObstacleColors(kind: ObstacleKind): {
  main: string;
  glow: string;
} {
  switch (kind) {
    case 'obsidian_monolith':
      return {main: '#272935', glow: THEME.crimson};
    case 'violet_prism_gate':
      return {main: THEME.violet, glow: THEME.violetGlow};
    case 'solar_prism_lock':
      return {main: THEME.solar, glow: THEME.solarGlow};
    case 'lunar_prism_lock':
      return {main: THEME.lunar, glow: THEME.lunarGlow};
    case 'charge_octahedron':
      return {main: THEME.chargeCyan, glow: THEME.chargeGold};
    case 'aegis_relic':
      return {main: THEME.aegisPearl, glow: THEME.aegisGold};
  }
}

export function circleIntersectsRect(
  cx: number,
  cy: number,
  r: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
): boolean {
  const closestX = Math.max(rx, Math.min(cx, rx + rw));
  const closestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy <= r * r;
}
