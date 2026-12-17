// tslint:disable
/* eslint-disable */
import {
  Activity,
  HelpCircle,
  Home,
  Menu,
  Play,
  RotateCw,
  Shield,
  Sparkles,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {getConfig, SECTORS, THEME, TOTAL_SECTORS} from './constants';
import {
  allocId,
  appendGameRunRecord,
  circleIntersectsRect,
  computePlayfieldLayout,
  createAegisDeflectSparks,
  createDeflectSparks,
  createRunId,
  createShatterParticles,
  FloatingCallout,
  GameRunRecord,
  getObstacleColors,
  getSectorDef,
  HARMONIC_CHIME_NOTES,
  HarmonicBolt,
  loadGameHistory,
  loadSaveProgress,
  Obstacle,
  persistSaveProgress,
  PlayfieldLayout,
  RunMode,
  RunOutcome,
  SaveProgress,
  ShardParticle,
  spawnAegisRelic,
  spawnWave,
  TrailPoint,
} from './gameEngine';
import LeaderboardModal from './LeaderboardModal';
import {
  approach,
  createTouchState,
  DirectTouchSurface,
  shapeAxis,
  TapButton,
  useTouchMode,
  useTouchReset,
} from './TouchControls';
import BackgroundMusic from './utils/BackgroundMusic';
import {
  createFixedStepper,
  drawAsset,
  gameAudio,
  GameState,
  MenuOverlay,
  prepareCanvas,
  useAssets,
  useAutoFocus,
  useInput,
} from './utils/helper';
import {
  usePlayground,
  usePlaygroundGameLifecycle,
  usePlaygroundResume,
  useRpc,
} from './utils/usePlayground';

const BACKGROUND_MUSIC_URL = 'assets/audio/bgm_observatory.mp3';

const ASSETS_MANIFEST: Record<string, string> = {
  observatory_backdrop: 'assets/images/observatory_backdrop.png',
  solar_core: 'assets/images/solar_core.png',
  lunar_core: 'assets/images/lunar_core.png',
  harmonic_bolt_solar: 'assets/images/harmonic_bolt_solar.png',
  harmonic_bolt_lunar: 'assets/images/harmonic_bolt_lunar.png',
  obsidian_monolith: 'assets/images/obsidian_monolith.png',
  violet_prism_gate: 'assets/images/violet_prism_gate.png',
  solar_prism_lock: 'assets/images/solar_prism_lock.png',
  lunar_prism_lock: 'assets/images/lunar_prism_lock.png',
  charge_octahedron: 'assets/images/charge_octahedron.png',
  aegis_relic: 'assets/images/aegis_relic.png',
};

interface CustomWindow extends Window {
  canHandleBackKey?: boolean;
}

interface HudSnapshot {
  integrity: number;
  maxIntegrity: number;
  charges: number;
  maxCharges: number;
  rechargeProgress: number; // 0..1 when charges === 0
  streak: number;
  multiplier: number;
  progressPct: number;
  distanceMeters: number;
  flipCooldownPct: number; // 0 = ready, 1 = just flipped
  launchCountdown: number; // > 0 during READY beat
  aegisTimeLeft: number; // > 0 during 10s Aegis Relic invincibility
  runMode: RunMode;
  infiniteLevel: number;
  shattersThisRun: number;
}

interface SimState {
  angle: number; // Solar Core angle (rad); Lunar Core is angle + PI
  angularVel: number; // rad/s
  steerSmoothed: number; // -1..1
  recoilY: number;
  muzzleFlash: number;
  flipCooldown: number;
  flipInvulnTimer: number;
  flipVisualTimer: number;
  hitInvulnTimer: number;
  aegisInvulnTimer: number;
  aegisSpawnTimer: number;
  fireCooldown: number;
  integrity: number;
  maxIntegrity: number;
  charges: number;
  maxCharges: number;
  autoRechargeTimer: number;
  streak: number;
  bestRunStreak: number;
  multiplier: number;
  shattersThisRun: number;
  distanceTraveled: number;
  cycleDistance: number;
  targetDistance: number;
  infiniteLevel: number;
  bgScrollY: number;
  waveTimer: number;
  waveIndex: number;
  elapsedSec: number;
  launchTimer: number;
  hitStopTimer: number;
  shakeTimer: number;
  shakeIntensity: number;
  runMode: RunMode;
  obstacles: Obstacle[];
  bolts: HarmonicBolt[];
  particles: ShardParticle[];
  callouts: FloatingCallout[];
  solarTrail: TrailPoint[];
  lunarTrail: TrailPoint[];
  stars: Array<{x: number; y: number; r: number; speed: number; alpha: number}>;
}

function createAmbientStars(width: number, height: number) {
  const stars: Array<{
    x: number;
    y: number;
    r: number;
    speed: number;
    alpha: number;
  }> = [];
  for (let i = 0; i < 48; i++) {
    stars.push({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 0.8 + Math.random() * 1.8,
      speed: 18 + Math.random() * 42,
      alpha: 0.16 + Math.random() * 0.34,
    });
  }
  return stars;
}

function createInitialSim(
  layout: PlayfieldLayout,
  sectorNum: number,
  runMode: RunMode,
  launchDuration = 0.85,
): SimState {
  const maxIntegrity = getConfig('startingIntegrity') as number;
  const startCharges = getConfig('startingCharges') as number;
  const maxCharges = Math.max(startCharges, getConfig('maxCharges') as number);
  const sector = getSectorDef(sectorNum);
  const baseDist = getConfig('sectorDistanceBase') as number;
  const targetDistance = Math.round(
    runMode === 'chromatic_infinite'
      ? baseDist * 1.15
      : baseDist * sector.distanceMultiplier,
  );
  return {
    angle: Math.PI, // Solar Core left (9 o'clock), Lunar Core right (3 o'clock) — clean upward sightlines
    angularVel: 0,
    steerSmoothed: 0,
    recoilY: 0,
    muzzleFlash: 0,
    flipCooldown: 0,
    flipInvulnTimer: 0,
    flipVisualTimer: 0,
    hitInvulnTimer: 0,
    aegisInvulnTimer: 0,
    aegisSpawnTimer: 10 + Math.random() * 5,
    fireCooldown: 0,
    integrity: maxIntegrity,
    maxIntegrity,
    charges: startCharges,
    maxCharges,
    autoRechargeTimer: 0,
    streak: 0,
    bestRunStreak: 0,
    multiplier: 1,
    shattersThisRun: 0,
    distanceTraveled: 0,
    cycleDistance: 0,
    targetDistance,
    infiniteLevel: 1,
    bgScrollY: 0,
    waveTimer: 0.45,
    waveIndex: 0,
    elapsedSec: 0,
    launchTimer: launchDuration,
    hitStopTimer: 0,
    shakeTimer: 0,
    shakeIntensity: 0,
    runMode,
    obstacles: [],
    bolts: [],
    particles: [],
    callouts: [],
    solarTrail: [],
    lunarTrail: [],
    stars: createAmbientStars(layout.width, layout.height),
  };
}

/**
 * Smoothly remaps active simulation entities when the viewport resizes or changes orientation mid-run.
 */
function remapSimToLayout(
  sim: SimState,
  prev: PlayfieldLayout,
  next: PlayfieldLayout,
) {
  if (
    prev.width === next.width &&
    prev.height === next.height &&
    prev.corridorLeft === next.corridorLeft &&
    prev.corridorWidth === next.corridorWidth
  ) {
    return;
  }
  const scaleRatio = next.scale / Math.max(0.1, prev.scale);
  const yRatio = next.height / Math.max(1, prev.height);

  for (const obs of sim.obstacles) {
    const uX = (obs.x - prev.corridorLeft) / Math.max(1, prev.corridorWidth);
    const uBase =
      (obs.baseX - prev.corridorLeft) / Math.max(1, prev.corridorWidth);
    obs.width = Math.max(24, Math.round(obs.width * scaleRatio));
    obs.height = Math.max(18, Math.round(obs.height * scaleRatio));
    obs.bobAmp = Math.round(obs.bobAmp * scaleRatio);
    obs.x = Math.max(
      next.corridorLeft + 2,
      Math.min(
        next.corridorRight - obs.width - 2,
        next.corridorLeft + uX * next.corridorWidth,
      ),
    );
    obs.baseX = Math.max(
      next.corridorLeft + 2,
      Math.min(
        next.corridorRight - obs.width - 2,
        next.corridorLeft + uBase * next.corridorWidth,
      ),
    );
    obs.y *= yRatio;
  }

  for (const bolt of sim.bolts) {
    const uX = (bolt.x - prev.corridorLeft) / Math.max(1, prev.corridorWidth);
    bolt.x = next.corridorLeft + uX * next.corridorWidth;
    bolt.y *= yRatio;
    bolt.width *= scaleRatio;
    bolt.height *= scaleRatio;
    bolt.vy = -(getConfig('boltSpeed') as number) * next.verticalScale;
  }

  for (const p of sim.particles) {
    p.x = (p.x / Math.max(1, prev.width)) * next.width;
    p.y *= yRatio;
  }
  for (const c of sim.callouts) {
    const uX = (c.x - prev.corridorLeft) / Math.max(1, prev.corridorWidth);
    c.x = next.corridorLeft + uX * next.corridorWidth;
    c.y *= yRatio;
  }
  for (const s of sim.stars) {
    s.x = (s.x / Math.max(1, prev.width)) * next.width;
    s.y = (s.y / Math.max(1, prev.height)) * next.height;
  }
  sim.solarTrail = [];
  sim.lunarTrail = [];
}

function getInitialViewportSize(): {width: number; height: number} {
  if (typeof window === 'undefined') {
    return {
      width: getConfig('baseCanvasWidth') as number,
      height: getConfig('baseCanvasHeight') as number,
    };
  }
  return {
    width: Math.max(300, window.innerWidth),
    height: Math.max(240, window.innerHeight - 48),
  };
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playfieldContainerRef = useRef<HTMLDivElement>(null);
  const stepperRef = useRef<ReturnType<typeof createFixedStepper>>();
  const lastCancelRef = useRef(false);

  // --- PLAYGROUND SDK INTEGRATION ---
  const {sdk, isReady} = usePlayground();
  const [exitChat] = useRpc<Record<string, unknown>, void>('ExitChat');

  // --- ASSETS & HYPNOTIC LOADER PROGRESS ---
  const {
    assets,
    isReady: rawAssetsReady,
    progress: assetProgress,
    loadedCount,
    totalCount,
  } = useAssets(ASSETS_MANIFEST);
  const [displayProgress, setDisplayProgress] = useState(0);
  const [loaderFinished, setLoaderFinished] = useState(false);

  useEffect(() => {
    if (loaderFinished) return;
    const targetPct = rawAssetsReady
      ? 100
      : Math.min(96, Math.round(assetProgress * 100));
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      setDisplayProgress((prev) => {
        if (prev >= targetPct) return prev;
        const speed = rawAssetsReady ? 135 : 90;
        return Math.min(targetPct, prev + dt * speed);
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [rawAssetsReady, assetProgress, loaderFinished]);

  useEffect(() => {
    if (rawAssetsReady && displayProgress >= 99.5 && !loaderFinished) {
      const timer = window.setTimeout(() => setLoaderFinished(true), 160);
      return () => window.clearTimeout(timer);
    }
  }, [rawAssetsReady, displayProgress, loaderFinished]);

  const assetsReady = rawAssetsReady && loaderFinished;

  if (!stepperRef.current) {
    const stepMs = getConfig('stepMs') as number;
    const maxSubSteps = getConfig('maxSubSteps') as number;
    stepperRef.current = createFixedStepper(stepMs, maxSubSteps);
  }

  // Load Google Fonts dynamically for distinctive Glassmorphism Astral Observatory typography
  useEffect(() => {
    const id = 'prism-orbit-google-fonts';
    if (!document.getElementById(id)) {
      const link = document.createElement('link');
      link.id = id;
      link.rel = 'stylesheet';
      link.href =
        'https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;900&family=Outfit:wght@400;600;700;800&display=swap';
      document.head.appendChild(link);
    }
    gameAudio.setVolume(getConfig('defaultSfxVolume') as number);
  }, []);

  // --- TOUCH STATE (outside helper.tsx) ---
  const touchRef = useRef(createTouchState());
  const showTouchControls = useTouchMode(touchRef);
  const showTouchControlsRef = useRef(showTouchControls);
  showTouchControlsRef.current = showTouchControls;

  // --- RESPONSIVE PLAYFIELD LAYOUT ---
  const initialVp = getInitialViewportSize();
  const layoutRef = useRef<PlayfieldLayout>(
    computePlayfieldLayout(initialVp.width, initialVp.height, showTouchControls),
  );

  // --- SAVE PROGRESS, HISTORY & SETTINGS ---
  const [saveData, setSaveData] = useState<SaveProgress>(() =>
    loadSaveProgress(),
  );
  const saveDataRef = useRef(saveData);
  saveDataRef.current = saveData;

  const [gameHistory, setGameHistory] = useState<GameRunRecord[]>(() =>
    loadGameHistory(),
  );

  const [isGameMenuOpen, setIsGameMenuOpen] = useState(false);
  const [isHowToPlayOpen, setIsHowToPlayOpen] = useState(false);
  const [isSectorSelectOpen, setIsSectorSelectOpen] = useState(false);
  const [sectorSelectTab, setSectorSelectTab] = useState<
    'infinite' | 'campaign'
  >('infinite');
  const [isSectorBriefingOpen, setIsSectorBriefingOpen] = useState(false);
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState(false);
  const [sfxMuted, setSfxMuted] = useState(false);
  const [musicMuted, setMusicMuted] = useState(false);
  const [assistOn, setAssistOn] = useState(false);
  const [goBannerVisible, setGoBannerVisible] = useState(false);
  const [levelUpToast, setLevelUpToast] = useState<{
    level: number;
    label: string;
    bonus: number;
  } | null>(null);

  const isGameMenuOpenRef = useRef(isGameMenuOpen);
  isGameMenuOpenRef.current = isGameMenuOpen;
  const isHowToPlayOpenRef = useRef(isHowToPlayOpen);
  isHowToPlayOpenRef.current = isHowToPlayOpen;
  const isSectorSelectOpenRef = useRef(isSectorSelectOpen);
  isSectorSelectOpenRef.current = isSectorSelectOpen;
  const isSectorBriefingOpenRef = useRef(isSectorBriefingOpen);
  isSectorBriefingOpenRef.current = isSectorBriefingOpen;
  const isLeaderboardOpenRef = useRef(isLeaderboardOpen);
  isLeaderboardOpenRef.current = isLeaderboardOpen;
  const assistOnRef = useRef(assistOn);
  assistOnRef.current = assistOn;
  const goBannerTimeoutRef = useRef<number | null>(null);
  const levelUpToastTimeoutRef = useRef<number | null>(null);

  // Extra keyboard/mouse action refs (for J/K/Shift/P and mouse clicks)
  const extraKeysRef = useRef({
    fire: false,
    flip: false,
    pause: false,
    mouseFireQueued: false,
    mouseFlipQueued: false,
  });
  const wasFirePressedRef = useRef(false);
  const wasFlipPressedRef = useRef(false);
  const wasPauseKeyRef = useRef(false);
  const wasPadBriefingDismissRef = useRef(false);

  const autoStartHandlerRef = useRef<() => void>(() => {});

  // Do not remove: Playground save/resume
  const {initialLevel, initialScore, persistenceEnabled, autoStartPending} =
    usePlaygroundResume({
      isReady,
      assetsReady,
      onAutoStart: () => {
        autoStartHandlerRef.current();
      },
    });

  const startLevel = Math.min(Math.max(1, initialLevel), TOTAL_SECTORS);
  const startScore = initialScore;

  const levelStartScoreRef = useRef(startScore);
  const prevLevelRef = useRef(startLevel);
  const runWonRef = useRef(false);
  const runModeRef = useRef<RunMode>('campaign');
  const currentRunIdRef = useRef<string>(createRunId());
  const runLoggedRef = useRef<boolean>(false);

  const [gameState, setGameState] = useState<GameState>({
    status: 'START',
    score: startScore,
    level: startLevel,
    lives: getConfig('startingIntegrity') as number,
  });

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;

  // CRITICAL: Call useTouchReset AFTER gameState and isGameMenuOpen declarations
  useTouchReset(
    touchRef,
    gameState.status,
    showTouchControls,
    isGameMenuOpen || isSectorBriefingOpen || isLeaderboardOpen,
  );

  // High-frequency simulation state kept strictly in ref
  const simRef = useRef<SimState>(
    createInitialSim(layoutRef.current, startLevel, 'campaign'),
  );

  // Live ResizeObserver + orientation listener so play area adapts cleanly to any device/orientation
  useEffect(() => {
    const syncLayout = () => {
      const container = playfieldContainerRef.current;
      const w = container
        ? container.clientWidth
        : Math.max(300, window.innerWidth);
      const h = container
        ? container.clientHeight
        : Math.max(240, window.innerHeight - 48);
      if (w <= 0 || h <= 0) return;
      const next = computePlayfieldLayout(w, h, showTouchControlsRef.current);
      const prev = layoutRef.current;
      if (
        prev.width !== next.width ||
        prev.height !== next.height ||
        prev.corridorLeft !== next.corridorLeft ||
        prev.corridorWidth !== next.corridorWidth ||
        prev.ringAnchorY !== next.ringAnchorY
      ) {
        remapSimToLayout(simRef.current, prev, next);
        layoutRef.current = next;
      }
    };

    syncLayout();
    let observer: ResizeObserver | null = null;
    if (
      typeof ResizeObserver !== 'undefined' &&
      playfieldContainerRef.current
    ) {
      observer = new ResizeObserver(syncLayout);
      observer.observe(playfieldContainerRef.current);
    }
    window.addEventListener('resize', syncLayout);
    window.addEventListener('orientationchange', syncLayout);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', syncLayout);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', syncLayout);
      window.removeEventListener('orientationchange', syncLayout);
      vv?.removeEventListener('resize', syncLayout);
    };
  }, [assetsReady, showTouchControls]);

  // Lightweight throttled HUD state for React header
  const [hud, setHud] = useState<HudSnapshot>(() => ({
    integrity: getConfig('startingIntegrity') as number,
    maxIntegrity: getConfig('startingIntegrity') as number,
    charges: getConfig('startingCharges') as number,
    maxCharges: getConfig('maxCharges') as number,
    rechargeProgress: 0,
    streak: 0,
    multiplier: 1,
    progressPct: 0,
    distanceMeters: 0,
    flipCooldownPct: 0,
    launchCountdown: 0,
    aegisTimeLeft: 0,
    runMode: 'campaign',
    infiniteLevel: 1,
    shattersThisRun: 0,
  }));
  const hudSyncAccumRef = useRef(0);

  useEffect(() => {
    if (gameState.level !== prevLevelRef.current) {
      prevLevelRef.current = gameState.level;
      levelStartScoreRef.current = gameStateRef.current.score;
    }
  }, [gameState.level]);

  useEffect(() => {
    if (gameState.status === 'VICTORY') {
      runWonRef.current = true;
    }
  }, [gameState.status]);

  // Win / lose stingers tied to gameState.status
  useEffect(() => {
    if (gameState.status === 'GAME_OVER') {
      gameAudio.playDefeatMotif();
    } else if (gameState.status === 'VICTORY') {
      gameAudio.playVictoryFanfare();
    } else if (gameState.status === 'LEVEL_COMPLETE') {
      gameAudio.playLevelUpStinger();
    }
  }, [gameState.status]);

  useEffect(() => {
    const canHandleBackKey =
      gameState.status !== 'START' ||
      isGameMenuOpen ||
      isHowToPlayOpen ||
      isSectorSelectOpen ||
      isSectorBriefingOpen ||
      isLeaderboardOpen;
    (window as CustomWindow).canHandleBackKey = canHandleBackKey;
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        {
          type: 'PLAYGROUND_CAN_HANDLE_BACK_KEY',
          value: canHandleBackKey,
        },
        '*',
      );
    }
  }, [
    gameState.status,
    isGameMenuOpen,
    isHowToPlayOpen,
    isSectorSelectOpen,
    isSectorBriefingOpen,
    isLeaderboardOpen,
  ]);

  // Omit static logicalSize so useInput maps live CSS canvas pixels after any resize
  const inputRef = useInput(canvasRef, true);

  // Extra keyboard listeners for PC gameplay (WASD/Arrows/Space/Enter/Shift/J/K/P) & menu arrow navigation
  useEffect(() => {
    const isGameplayActive = () =>
      gameStateRef.current.status === 'PLAYING' &&
      !isGameMenuOpenRef.current &&
      !isHowToPlayOpenRef.current &&
      !isSectorBriefingOpenRef.current &&
      !isSectorSelectOpenRef.current &&
      !isLeaderboardOpenRef.current;

    const moveMenuFocus = (delta: 1 | -1) => {
      const dialogs = Array.from(
        document.querySelectorAll<HTMLElement>(
          '[role="dialog"], [data-overlay-container]',
        ),
      ).filter((el) => el.offsetParent !== null);
      const scope: ParentNode =
        dialogs.length > 0 ? dialogs[dialogs.length - 1] : document;
      const buttons = Array.from(
        scope.querySelectorAll<HTMLButtonElement>('button:not([disabled])'),
      ).filter((btn) => btn.offsetParent !== null);
      if (buttons.length === 0) return;
      const active = document.activeElement as HTMLButtonElement | null;
      const idx = active ? buttons.indexOf(active) : -1;
      const nextIdx =
        idx === -1
          ? delta > 0
            ? 0
            : buttons.length - 1
          : (idx + delta + buttons.length) % buttons.length;
      buttons[nextIdx]?.focus();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyJ' || e.key === 'j' || e.key === 'J') {
        extraKeysRef.current.fire = true;
      }
      if (
        e.code === 'ShiftLeft' ||
        e.code === 'ShiftRight' ||
        e.key === 'Shift' ||
        e.code === 'KeyK' ||
        e.key === 'k' ||
        e.key === 'K'
      ) {
        extraKeysRef.current.flip = true;
      }
      if (e.code === 'KeyP' || e.key === 'p' || e.key === 'P') {
        extraKeysRef.current.pause = true;
      }

      if (isGameplayActive()) {
        const isPlayKey = [
          'Space',
          ' ',
          'Enter',
          'ArrowLeft',
          'ArrowRight',
          'ArrowUp',
          'ArrowDown',
          'KeyW',
          'KeyA',
          'KeyS',
          'KeyD',
          'KeyJ',
          'KeyK',
          'ShiftLeft',
          'ShiftRight',
        ].includes(e.code) || [' ', 'Enter'].includes(e.key);
        if (isPlayKey) {
          e.preventDefault();
          const active = document.activeElement as HTMLElement | null;
          if (active && active !== document.body && active.tagName === 'BUTTON') {
            active.blur();
          }
        }
      } else if (
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        (e.code === 'ArrowDown' ||
          e.code === 'ArrowRight' ||
          e.code === 'ArrowUp' ||
          e.code === 'ArrowLeft')
      ) {
        const active = document.activeElement as HTMLElement | null;
        if (!active || !['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)) {
          e.preventDefault();
          moveMenuFocus(
            e.code === 'ArrowDown' || e.code === 'ArrowRight' ? 1 : -1,
          );
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyJ' || e.key === 'j' || e.key === 'J') {
        extraKeysRef.current.fire = false;
      }
      if (
        e.code === 'ShiftLeft' ||
        e.code === 'ShiftRight' ||
        e.key === 'Shift' ||
        e.code === 'KeyK' ||
        e.key === 'k' ||
        e.key === 'K'
      ) {
        extraKeysRef.current.flip = false;
      }
      if (e.code === 'KeyP' || e.key === 'p' || e.key === 'P') {
        extraKeysRef.current.pause = false;
      }
    };
    const onBlur = () => {
      extraKeysRef.current.fire = false;
      extraKeysRef.current.flip = false;
      extraKeysRef.current.pause = false;
      extraKeysRef.current.mouseFireQueued = false;
      extraKeysRef.current.mouseFlipQueued = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // Cleanup any GO / Level-Up toast timeouts on unmount
  useEffect(() => {
    return () => {
      if (goBannerTimeoutRef.current !== null) {
        window.clearTimeout(goBannerTimeoutRef.current);
      }
      if (levelUpToastTimeoutRef.current !== null) {
        window.clearTimeout(levelUpToastTimeoutRef.current);
      }
    };
  }, []);

  const syncHudFromSim = useCallback((sim: SimState) => {
    const flipCdMax = Math.max(0.1, getConfig('phaseFlipCooldown') as number);
    const autoRegenMax = assistOnRef.current
      ? Math.max(0.8, (getConfig('autoRechargeSec') as number) * 0.72)
      : Math.max(0.8, getConfig('autoRechargeSec') as number);

    const progressPct =
      sim.runMode === 'campaign'
        ? Math.min(
            100,
            Math.floor(
              (sim.distanceTraveled / Math.max(1, sim.targetDistance)) * 100,
            ),
          )
        : Math.min(
            99,
            Math.floor(
              (sim.cycleDistance / Math.max(1, sim.targetDistance)) * 100,
            ),
          );

    setHud({
      integrity: sim.integrity,
      maxIntegrity: sim.maxIntegrity,
      charges: sim.charges,
      maxCharges: sim.maxCharges,
      rechargeProgress:
        sim.charges === 0 ? Math.min(1, sim.autoRechargeTimer / autoRegenMax) : 0,
      streak: sim.streak,
      multiplier: sim.multiplier,
      progressPct,
      distanceMeters: Math.floor(sim.distanceTraveled / 20),
      flipCooldownPct: Math.max(0, Math.min(1, sim.flipCooldown / flipCdMax)),
      launchCountdown: sim.launchTimer,
      aegisTimeLeft: sim.aegisInvulnTimer,
      runMode: sim.runMode,
      infiniteLevel: sim.infiniteLevel,
      shattersThisRun: sim.shattersThisRun,
    });
  }, []);

  const updateSavedRecords = useCallback(
    (
      finalScore: number,
      sectorCleared: number | null,
      runMode: RunMode,
      bestRunStreak: number,
      distanceMeters = 0,
      infiniteLevel = 1,
      sectorLevel?: number,
    ) => {
      const curLevel = sectorLevel ?? gameStateRef.current.level;
      setSaveData((prev) => {
        const next: SaveProgress = {
          ...prev,
          endlessUnlocked: true,
          sectorBestScores: {...prev.sectorBestScores},
          sectorInfiniteBestScores: {...prev.sectorInfiniteBestScores},
          sectorInfiniteBestLevels: {...prev.sectorInfiniteBestLevels},
          bestStreak: Math.max(prev.bestStreak, bestRunStreak),
        };
        if (runMode === 'chromatic_infinite') {
          next.bestEndlessScore = Math.max(prev.bestEndlessScore, finalScore);
          next.bestEndlessDistance = Math.max(
            prev.bestEndlessDistance,
            distanceMeters,
          );
          next.bestChromaticLevel = Math.max(
            prev.bestChromaticLevel,
            infiniteLevel,
          );
        } else if (runMode === 'sector_infinite') {
          next.sectorInfiniteBestScores[curLevel] = Math.max(
            prev.sectorInfiniteBestScores[curLevel] ?? 0,
            finalScore,
          );
          next.sectorInfiniteBestLevels[curLevel] = Math.max(
            prev.sectorInfiniteBestLevels[curLevel] ?? 0,
            infiniteLevel,
          );
        } else {
          next.bestCampaignScore = Math.max(prev.bestCampaignScore, finalScore);
          next.sectorBestScores[curLevel] = Math.max(
            prev.sectorBestScores[curLevel] ?? 0,
            finalScore,
          );
          if (sectorCleared !== null) {
            if (sectorCleared >= TOTAL_SECTORS) {
              next.unlockedSector = TOTAL_SECTORS;
            } else {
              next.unlockedSector = Math.max(
                prev.unlockedSector,
                Math.min(TOTAL_SECTORS, sectorCleared + 1),
              );
            }
          }
        }
        persistSaveProgress(next);
        return next;
      });
    },
    [],
  );

  const recordRunHistory = useCallback(
    (
      outcome: RunOutcome,
      finalScore: number,
      sim: SimState,
      sectorLevel: number,
    ) => {
      if (runLoggedRef.current) return;
      // Avoid logging untouched runs if user backed out before briefing ended or without active play
      if (
        outcome === 'ENDED' &&
        (isSectorBriefingOpenRef.current ||
          (sim.distanceTraveled < 60 &&
            sim.shattersThisRun === 0 &&
            finalScore <= levelStartScoreRef.current))
      ) {
        return;
      }
      runLoggedRef.current = true;
      const distMeters = Math.floor(sim.distanceTraveled / 20);
      const progressPct =
        sim.runMode === 'campaign'
          ? outcome === 'CLEARED' || outcome === 'VICTORY'
            ? 100
            : Math.min(
                100,
                Math.floor(
                  (sim.distanceTraveled / Math.max(1, sim.targetDistance)) * 100,
                ),
              )
          : Math.min(
              99,
              Math.floor(
                (sim.cycleDistance / Math.max(1, sim.targetDistance)) * 100,
              ),
            );
      const secDef = getSectorDef(sectorLevel);
      const draft: Omit<GameRunRecord, 'runNumber'> = {
        id: currentRunIdRef.current,
        timestamp: Date.now(),
        mode: sim.runMode,
        sector:
          sim.runMode === 'chromatic_infinite' ? 'Chromatic ∞' : sectorLevel,
        sectorName:
          sim.runMode === 'chromatic_infinite'
            ? 'Infinite Chromatic'
            : secDef.name,
        score: Math.max(0, Math.round(finalScore)),
        maxStreak: sim.bestRunStreak,
        distance: distMeters,
        progressPct,
        infiniteLevel: sim.runMode === 'campaign' ? 0 : sim.infiniteLevel,
        shatteredCount: sim.shattersThisRun,
        outcome,
      };
      setGameHistory((prev) => appendGameRunRecord(prev, draft));
    },
    [],
  );

  const dismissSectorBriefing = useCallback(() => {
    if (!isSectorBriefingOpenRef.current) return;
    isSectorBriefingOpenRef.current = false;
    gameAudio.playCrispClick();
    setIsSectorBriefingOpen(false);
    // Reset edge-trigger refs so Space/Enter/Tap dismissal does not misfire a bolt on frame 1
    wasFirePressedRef.current = true;
    wasFlipPressedRef.current = true;
    extraKeysRef.current.mouseFireQueued = false;
    extraKeysRef.current.mouseFlipQueued = false;
    touchRef.current.taps = {};
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, []);

  // Allow Space or Enter anywhere to dismiss the active Sector Rules Briefing Pop-Up
  useEffect(() => {
    if (
      !isSectorBriefingOpen ||
      isGameMenuOpen ||
      isHowToPlayOpen ||
      isLeaderboardOpen
    ) {
      return;
    }
    const onBriefingKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (
        e.code === 'Space' ||
        e.key === ' ' ||
        e.code === 'Enter' ||
        e.key === 'Enter'
      ) {
        e.preventDefault();
        dismissSectorBriefing();
      }
    };
    window.addEventListener('keydown', onBriefingKeyDown);
    return () => window.removeEventListener('keydown', onBriefingKeyDown);
  }, [
    isSectorBriefingOpen,
    isGameMenuOpen,
    isHowToPlayOpen,
    isLeaderboardOpen,
    dismissSectorBriefing,
  ]);

  // --- CORE LIFECYCLE: startRun / initGame / resetGame ---
  const startRun = useCallback(
    (
      level: number,
      score: number,
      runMode: RunMode = 'campaign',
      skipBriefing = false,
    ) => {
      const clampedLevel = Math.min(Math.max(1, level), TOTAL_SECTORS);
      levelStartScoreRef.current = score;
      prevLevelRef.current = clampedLevel;
      runWonRef.current = false;
      runModeRef.current = runMode;
      currentRunIdRef.current = createRunId();
      runLoggedRef.current = false;

      if (goBannerTimeoutRef.current !== null) {
        window.clearTimeout(goBannerTimeoutRef.current);
        goBannerTimeoutRef.current = null;
      }
      if (levelUpToastTimeoutRef.current !== null) {
        window.clearTimeout(levelUpToastTimeoutRef.current);
        levelUpToastTimeoutRef.current = null;
      }
      setGoBannerVisible(false);
      setLevelUpToast(null);
      setIsGameMenuOpen(false);
      setIsHowToPlayOpen(false);
      setIsSectorSelectOpen(false);
      setIsLeaderboardOpen(false);
      isSectorBriefingOpenRef.current = !skipBriefing;
      setIsSectorBriefingOpen(!skipBriefing);

      const freshSim = createInitialSim(
        layoutRef.current,
        clampedLevel,
        runMode,
        skipBriefing ? 1.2 : 0.85,
      );
      simRef.current = freshSim;
      syncHudFromSim(freshSim);

      // Reset edge-trigger refs so opening button click doesn't misfire a bolt
      wasFirePressedRef.current = true;
      wasFlipPressedRef.current = true;
      extraKeysRef.current.mouseFireQueued = false;
      extraKeysRef.current.mouseFlipQueued = false;
      touchRef.current.taps = {};

      setGameState({
        status: 'PLAYING',
        level: clampedLevel,
        score,
        lives: freshSim.integrity,
      });

      if (sdk) {
        sdk.startGame();
      }
    },
    [sdk, syncHudFromSim],
  );

  // START and TRY AGAIN
  const initGame = useCallback(() => {
    gameAudio.playCrispClick();
    if (runModeRef.current === 'chromatic_infinite') {
      startRun(TOTAL_SECTORS, 0, 'chromatic_infinite');
      return;
    }
    if (runModeRef.current === 'sector_infinite') {
      startRun(gameStateRef.current.level, 0, 'sector_infinite');
      return;
    }
    if (persistenceEnabled && !runWonRef.current) {
      startRun(
        gameStateRef.current.level,
        levelStartScoreRef.current,
        'campaign',
      );
    } else {
      startRun(1, 0, 'campaign');
    }
  }, [startRun, persistenceEnabled]);

  autoStartHandlerRef.current = () => {
    if (gameStateRef.current.status === 'START') {
      initGame();
    }
  };

  // PLAY AGAIN after VICTORY
  const resetGame = useCallback(() => {
    gameAudio.playCrispClick();
    startRun(1, 0, 'campaign');
  }, [startRun]);

  const startEndlessRun = useCallback(() => {
    gameAudio.playCrispClick();
    startRun(TOTAL_SECTORS, 0, 'chromatic_infinite');
  }, [startRun]);

  const startSectorInfiniteRun = useCallback(
    (sectorId: number) => {
      gameAudio.playCrispClick();
      startRun(sectorId, 0, 'sector_infinite');
    },
    [startRun],
  );

  const advanceToNextSector = useCallback(() => {
    gameAudio.playCrispClick();
    const nextLevel = Math.min(TOTAL_SECTORS, gameStateRef.current.level + 1);
    startRun(nextLevel, gameStateRef.current.score, 'campaign');
  }, [startRun]);

  const quitToMainMenu = useCallback(() => {
    gameAudio.playCrispClick();
    if (gameStateRef.current.status === 'PLAYING') {
      const sim = simRef.current;
      const curScore = gameStateRef.current.score;
      const curLevel = gameStateRef.current.level;
      if (
        !isSectorBriefingOpenRef.current &&
        (sim.distanceTraveled >= 60 ||
          sim.shattersThisRun > 0 ||
          curScore > levelStartScoreRef.current)
      ) {
        updateSavedRecords(
          curScore,
          null,
          sim.runMode,
          sim.bestRunStreak,
          Math.floor(sim.distanceTraveled / 20),
          sim.infiniteLevel,
          curLevel,
        );
        recordRunHistory('ENDED', curScore, sim, curLevel);
      }
    }
    if (levelUpToastTimeoutRef.current !== null) {
      window.clearTimeout(levelUpToastTimeoutRef.current);
      levelUpToastTimeoutRef.current = null;
    }
    setLevelUpToast(null);
    setIsGameMenuOpen(false);
    setIsHowToPlayOpen(false);
    setIsSectorSelectOpen(false);
    setIsSectorBriefingOpen(false);
    setIsLeaderboardOpen(false);
    setGoBannerVisible(false);
    runModeRef.current = 'campaign';
    setGameState((prev) => ({...prev, status: 'START'}));
  }, [recordRunHistory, updateSavedRecords]);

  // --- PLAYGROUND SDK SCORE & LIFECYCLE REPORTING ---
  usePlaygroundGameLifecycle(gameState, sdk);

  // Auto-start when ?autoplay is in URL
  const hasAutoplayed = useRef(false);
  useEffect(() => {
    if (
      !hasAutoplayed.current &&
      assetsReady &&
      new URLSearchParams(window.location.search).has('autoplay')
    ) {
      hasAutoplayed.current = true;
      startRun(startLevel, startScore, 'campaign', true);
    }
  }, [startRun, startLevel, startScore, assetsReady]);

  // Helper to get responsive Solar & Lunar world coordinates inside the live viewport
  const getCorePositions = (sim: SimState, layout: PlayfieldLayout) => {
    const orbitR = layout.orbitRadius;
    const cx = layout.centerX;
    const cy = layout.ringAnchorY + sim.recoilY * layout.scale;
    const solarX = cx + Math.cos(sim.angle) * orbitR;
    const solarY = cy + Math.sin(sim.angle) * orbitR;
    const lunarX = cx + Math.cos(sim.angle + Math.PI) * orbitR;
    const lunarY = cy + Math.sin(sim.angle + Math.PI) * orbitR;
    return {cx, cy, orbitR, solarX, solarY, lunarX, lunarY};
  };

  // --- MAIN SIMULATION UPDATE ---
  const update = (dt: number) => {
    const sim = simRef.current;
    const layout = layoutRef.current;

    // Gentle idle animation on START screen or while Sector Rules Briefing Pop-Up is active
    if (
      gameStateRef.current.status === 'START' ||
      (gameStateRef.current.status === 'PLAYING' &&
        isSectorBriefingOpenRef.current)
    ) {
      sim.elapsedSec += dt;
      if (gameStateRef.current.status === 'START') {
        sim.angle += 0.45 * dt;
      }
      sim.bgScrollY = (sim.bgScrollY + 42 * dt) % (layout.height * 2);
      for (const s of sim.stars) {
        s.y += s.speed * 0.5 * dt;
        if (s.y > layout.height + 4) {
          s.y = -4;
          s.x = Math.random() * layout.width;
        }
      }
      return;
    }

    if (gameStateRef.current.status !== 'PLAYING') return;
    if (
      isGameMenuOpenRef.current ||
      isHowToPlayOpenRef.current ||
      isLeaderboardOpenRef.current
    ) {
      return;
    }

    sim.elapsedSec += dt;

    // Micro hit-stop pause on heavy multi-shatters
    if (sim.hitStopTimer > 0) {
      sim.hitStopTimer = Math.max(0, sim.hitStopTimer - dt);
      return;
    }

    const input = inputRef.current;
    const touch = touchRef.current;
    const extra = extraKeysRef.current;
    const assistActive = assistOnRef.current;

    // Poll optional Gamepad input
    let padAxisX = 0;
    let padFire = false;
    let padFlip = false;
    try {
      const pads = navigator.getGamepads?.();
      if (pads) {
        for (const pad of pads) {
          if (!pad) continue;
          const ax = pad.axes?.[0] ?? 0;
          if (Math.abs(ax) > 0.15) padAxisX = ax;
          if (pad.buttons?.[14]?.pressed) padAxisX = -1;
          if (pad.buttons?.[15]?.pressed) padAxisX = 1;
          if (pad.buttons?.[0]?.pressed || pad.buttons?.[7]?.pressed) {
            padFire = true;
          }
          if (
            pad.buttons?.[1]?.pressed ||
            pad.buttons?.[2]?.pressed ||
            pad.buttons?.[6]?.pressed
          ) {
            padFlip = true;
          }
          break;
        }
      }
    } catch {
      // Ignore gamepad sandbox errors
    }

    // --- 1. ANALOG, DIRECT SCREEN-TOUCH & KEYBOARD ROTATION ---
    const kbSteer =
      (input.actions.right ? 1 : 0) - (input.actions.left ? 1 : 0);
    let targetSteer = kbSteer;
    if (touch.stickActive) {
      targetSteer = shapeAxis(
        touch.stickX,
        getConfig('touchDeadZone') as number,
        getConfig('touchSteerExpo') as number,
      );
    } else if (touch.directTouchActive) {
      targetSteer = touch.directSteer;
    } else if (Math.abs(padAxisX) > 0.15) {
      targetSteer = shapeAxis(
        padAxisX,
        getConfig('touchDeadZone') as number,
        getConfig('touchSteerExpo') as number,
      );
    }

    const steerRate =
      targetSteer === 0
        ? (getConfig('steerReturnRate') as number)
        : (getConfig('steerRate') as number);
    sim.steerSmoothed = approach(sim.steerSmoothed, targetSteer, steerRate, dt);
    const maxAngularRad =
      ((getConfig('angularSpeedDeg') as number) * Math.PI) / 180;
    sim.angularVel = sim.steerSmoothed * maxAngularRad;
    sim.angle += sim.angularVel * dt;

    // Update orbital arc trails
    const {solarX, solarY, lunarX, lunarY} = getCorePositions(sim, layout);
    if (Math.abs(sim.angularVel) > 0.25 || sim.flipVisualTimer > 0) {
      sim.solarTrail.push({x: solarX, y: solarY, age: 0});
      sim.lunarTrail.push({x: lunarX, y: lunarY, age: 0});
      if (sim.solarTrail.length > 22) sim.solarTrail.shift();
      if (sim.lunarTrail.length > 22) sim.lunarTrail.shift();
    }
    for (let i = sim.solarTrail.length - 1; i >= 0; i--) {
      sim.solarTrail[i].age += dt;
      if (sim.solarTrail[i].age > 0.26) sim.solarTrail.splice(i, 1);
    }
    for (let i = sim.lunarTrail.length - 1; i >= 0; i--) {
      sim.lunarTrail[i].age += dt;
      if (sim.lunarTrail[i].age > 0.26) sim.lunarTrail.splice(i, 1);
    }

    // --- 2. PHASE FLIP (180 DEG SNAP) ---
    sim.flipCooldown = Math.max(0, sim.flipCooldown - dt);
    sim.flipInvulnTimer = Math.max(0, sim.flipInvulnTimer - dt);
    sim.flipVisualTimer = Math.max(0, sim.flipVisualTimer - dt);

    const flipKeyNow = extra.flip || input.actions.down || padFlip;
    const flipTapQueued = (touch.taps.flip ?? 0) > 0 || extra.mouseFlipQueued;
    const flipTriggered =
      (flipKeyNow && !wasFlipPressedRef.current) || flipTapQueued;
    wasFlipPressedRef.current = flipKeyNow;
    touch.taps.flip = 0;
    extra.mouseFlipQueued = false;

    if (flipTriggered && sim.flipCooldown <= 0) {
      sim.angle += Math.PI;
      sim.flipCooldown = getConfig('phaseFlipCooldown') as number;
      sim.flipInvulnTimer = getConfig('phaseFlipInvulnSec') as number;
      sim.flipVisualTimer = 0.26;
      gameAudio.playShieldBlock();

      // Shimmer ring particles at both swapped core positions
      const after = getCorePositions(sim, layout);
      sim.particles.push(
        ...createShatterParticles(
          after.solarX - 15 * layout.scale,
          after.solarY - 15 * layout.scale,
          30 * layout.scale,
          30 * layout.scale,
          THEME.solar,
          THEME.solarGlow,
          6,
        ),
        ...createShatterParticles(
          after.lunarX - 15 * layout.scale,
          after.lunarY - 15 * layout.scale,
          30 * layout.scale,
          30 * layout.scale,
          THEME.lunar,
          THEME.lunarGlow,
          6,
        ),
      );
    }

    // --- 3. HARMONIC PULSE FIRING (STRAIGHT UPWARD — 12 O'CLOCK) ---
    sim.fireCooldown = Math.max(0, sim.fireCooldown - dt);
    sim.recoilY = approach(sim.recoilY, 0, 18, dt);
    sim.muzzleFlash = Math.max(0, sim.muzzleFlash - dt);

    const fireKeyNow =
      input.actions.confirm || input.actions.up || extra.fire || padFire;
    const fireTapQueued = (touch.taps.pulse ?? 0) > 0 || extra.mouseFireQueued;
    const fireTriggered =
      (fireKeyNow && !wasFirePressedRef.current) || fireTapQueued;
    wasFirePressedRef.current = fireKeyNow;
    touch.taps.pulse = 0;
    extra.mouseFireQueued = false;

    if (fireTriggered && sim.fireCooldown <= 0 && sim.launchTimer <= 0.7) {
      if (sim.charges > 0) {
        sim.charges -= 1;
        sim.fireCooldown = getConfig('fireCooldownSec') as number;
        sim.recoilY = 8;
        sim.muzzleFlash = 0.14;
        const empowered = sim.multiplier >= 3;
        const boltScale = (empowered ? 1.18 : 1.0) * layout.scale;
        const boltSpeed =
          (getConfig('boltSpeed') as number) * layout.verticalScale;
        const curPos = getCorePositions(sim, layout);

        // Source bolts face right; rotated -PI/2, width = narrow thickness, height = elongated length
        const sThick = (getConfig('assetSolarBoltHeight') as number) * boltScale;
        const sLen = sThick * (getConfig('assetSolarBoltAspectRatio') as number);
        const lThick = (getConfig('assetLunarBoltHeight') as number) * boltScale;
        const lLen = lThick * (getConfig('assetLunarBoltAspectRatio') as number);
        const muzzleOffset = 20 * layout.scale;

        sim.bolts.push(
          {
            id: allocId(),
            kind: 'solar',
            x: curPos.solarX,
            y: curPos.solarY - muzzleOffset,
            vy: -boltSpeed,
            width: sThick,
            height: sLen,
            empowered,
            alive: true,
          },
          {
            id: allocId(),
            kind: 'lunar',
            x: curPos.lunarX,
            y: curPos.lunarY - muzzleOffset,
            vy: -boltSpeed,
            width: lThick,
            height: lLen,
            empowered,
            alive: true,
          },
        );
        gameAudio.playArcadeLaser();
      } else {
        gameAudio.playErrorBuzz();
        const curPos = getCorePositions(sim, layout);
        sim.callouts.push({
          x: curPos.cx,
          y: curPos.cy - 44 * layout.scale,
          vy: -42,
          text: 'RECHARGING...',
          color: THEME.chargeCyan,
          life: 0,
          maxLife: 0.65,
          scale: Math.max(0.75, 0.9 * layout.scale),
        });
      }
    }

    // Emergency anti-softlock passive recharge when at 0 charges
    if (sim.charges === 0) {
      const autoRegenSec = assistActive
        ? Math.max(0.8, (getConfig('autoRechargeSec') as number) * 0.72)
        : Math.max(0.8, getConfig('autoRechargeSec') as number);
      sim.autoRechargeTimer += dt;
      if (sim.autoRechargeTimer >= autoRegenSec) {
        sim.autoRechargeTimer = 0;
        sim.charges = 1;
        gameAudio.playCoinPickup();
        const curPos = getCorePositions(sim, layout);
        sim.callouts.push({
          x: curPos.cx + 24 * layout.scale,
          y: curPos.cy - 30 * layout.scale,
          vy: -48,
          text: '+1 PULSE',
          color: THEME.chargeCyan,
          life: 0,
          maxLife: 0.75,
          scale: Math.max(0.8, 0.95 * layout.scale),
        });
      }
    } else {
      sim.autoRechargeTimer = 0;
    }

    // --- 4. POST-START LAUNCH GAP (snappy READY beat; early release on input) ---
    if (sim.launchTimer > 0) {
      const prevLaunch = sim.launchTimer;
      if (
        sim.launchTimer <= 0.55 &&
        (Math.abs(targetSteer) > 0.25 || fireTriggered || flipTriggered)
      ) {
        sim.launchTimer = 0;
      } else {
        sim.launchTimer = Math.max(0, sim.launchTimer - dt);
      }

      // Gently scroll background downward during launch beat so scene is vibrant
      sim.bgScrollY = (sim.bgScrollY + 56 * dt) % (layout.height * 2);

      if (prevLaunch > 0 && sim.launchTimer <= 0) {
        setGoBannerVisible(true);
        if (goBannerTimeoutRef.current !== null) {
          window.clearTimeout(goBannerTimeoutRef.current);
        }
        goBannerTimeoutRef.current = window.setTimeout(() => {
          setGoBannerVisible(false);
          goBannerTimeoutRef.current = null;
        }, 600);
      }

      // Still update bolts & particles fired during early release
      updateParticlesAndCallouts(sim, dt);
      hudSyncAccumRef.current += dt;
      if (hudSyncAccumRef.current >= 0.06) {
        hudSyncAccumRef.current = 0;
        syncHudFromSim(sim);
      }
      return;
    }

    // --- 5. CORRIDOR SCROLLING, INFINITE LEVEL ESCALATION, WAVE & AEGIS RELIC SPAWNING ---
    const curSectorNum = gameStateRef.current.level;
    const sector = getSectorDef(curSectorNum);
    const infiniteSpeedBoost =
      sim.runMode === 'sector_infinite'
        ? Math.min(
            0.85,
            (sim.infiniteLevel - 1) * 0.085 +
              (sim.cycleDistance / Math.max(1, sim.targetDistance)) * 0.03,
          )
        : sim.runMode === 'chromatic_infinite'
          ? Math.min(
              0.75,
              (sim.infiniteLevel - 1) * 0.075 + sim.distanceTraveled / 42000,
            )
          : 0;
    const assistSlowFactor = assistActive ? 0.85 : 1.0;
    const effectiveScrollMultiplier = Math.min(
      2.35,
      sector.scrollMultiplier + infiniteSpeedBoost,
    );
    const logicalScrollSpeed =
      (getConfig('baseScrollSpeed') as number) *
      effectiveScrollMultiplier *
      assistSlowFactor;
    // Scale physical pixel descent by verticalScale so reaction time stays consistent on short landscape phones
    const pixelScrollSpeed = logicalScrollSpeed * layout.verticalScale;

    const deltaDist = logicalScrollSpeed * dt;
    sim.distanceTraveled += deltaDist;
    sim.cycleDistance += deltaDist;
    sim.bgScrollY =
      (sim.bgScrollY + pixelScrollSpeed * 0.34 * dt) % (layout.height * 2);

    for (const s of sim.stars) {
      s.y += (s.speed + pixelScrollSpeed * 0.14) * dt;
      if (s.y > layout.height + 6) {
        s.y = -6;
        s.x = Math.random() * layout.width;
      }
    }

    // Check Sector Completion (Campaign Mode)
    if (
      sim.runMode === 'campaign' &&
      sim.distanceTraveled >= sim.targetDistance
    ) {
      const sectorBonus = 500 * curSectorNum + sim.integrity * 200;
      const nextScore = gameStateRef.current.score + sectorBonus;
      const outcome: RunOutcome =
        curSectorNum >= TOTAL_SECTORS ? 'VICTORY' : 'CLEARED';

      updateSavedRecords(
        nextScore,
        curSectorNum,
        'campaign',
        sim.bestRunStreak,
        Math.floor(sim.distanceTraveled / 20),
        0,
        curSectorNum,
      );
      recordRunHistory(outcome, nextScore, sim, curSectorNum);
      syncHudFromSim(sim);

      if (curSectorNum >= TOTAL_SECTORS) {
        // Final sector goes directly to VICTORY (never LEVEL_COMPLETE first)
        setGameState((prev) => ({
          ...prev,
          score: nextScore,
          status: 'VICTORY',
          lives: sim.integrity,
        }));
      } else {
        setGameState((prev) => ({
          ...prev,
          score: nextScore,
          status: 'LEVEL_COMPLETE',
          lives: sim.integrity,
        }));
      }
      return;
    }

    // Check Infinite Level-Up Cycle (Per-Sector Infinite & Chromatic Infinite)
    let levelUpBonusPoints = 0;
    if (
      sim.runMode !== 'campaign' &&
      sim.cycleDistance >= sim.targetDistance
    ) {
      sim.cycleDistance -= sim.targetDistance;
      sim.infiniteLevel += 1;
      levelUpBonusPoints = 250 * sim.infiniteLevel;
      const projectedScore = gameStateRef.current.score + levelUpBonusPoints;

      gameAudio.playLevelUpStinger();
      const curPos = getCorePositions(sim, layout);
      sim.callouts.push({
        x: curPos.cx,
        y: curPos.cy - 68 * layout.scale,
        vy: -52,
        text: `LVL ${sim.infiniteLevel} REACHED! +${levelUpBonusPoints}`,
        color:
          sim.runMode === 'sector_infinite'
            ? THEME.violetGlow
            : THEME.lunarGlow,
        life: 0,
        maxLife: 1.25,
        scale: Math.max(0.86, 1.08 * layout.scale),
      });

      const toastLabel =
        sim.runMode === 'sector_infinite'
          ? `Sector ${curSectorNum} ∞ · ${sector.name}`
          : 'Infinite Chromatic Mode';
      setLevelUpToast({
        level: sim.infiniteLevel,
        label: toastLabel,
        bonus: levelUpBonusPoints,
      });
      if (levelUpToastTimeoutRef.current !== null) {
        window.clearTimeout(levelUpToastTimeoutRef.current);
      }
      levelUpToastTimeoutRef.current = window.setTimeout(() => {
        setLevelUpToast(null);
        levelUpToastTimeoutRef.current = null;
      }, 1900);

      updateSavedRecords(
        projectedScore,
        null,
        sim.runMode,
        sim.bestRunStreak,
        Math.floor(sim.distanceTraveled / 20),
        sim.infiniteLevel,
        curSectorNum,
      );
      syncHudFromSim(sim);
    }

    // Spawn waves unless near the very end of a campaign sector (clear runway)
    const remainingDist = sim.targetDistance - sim.distanceTraveled;
    const canSpawnWave =
      sim.runMode !== 'campaign' || remainingDist > logicalScrollSpeed * 2.1;

    if (canSpawnWave) {
      sim.waveTimer -= dt;
      if (sim.waveTimer <= 0) {
        const baseSpawnY = -Math.round(86 * layout.verticalScale);
        const ringSpan = (layout.orbitRadius + layout.coreRadius) * 2;
        const ringClearance = Math.round(ringSpan * 1.38 + 44 * layout.scale);
        const speedReactionGap = Math.round(pixelScrollSpeed * 0.92);
        const viewportFloor = Math.round(
          Math.max(250 * layout.verticalScale, layout.ringAnchorY * 0.44),
        );
        const minInterWaveGap = Math.max(
          ringClearance,
          speedReactionGap,
          viewportFloor,
        );
        let highestBarrierY = Infinity;
        for (const o of sim.obstacles) {
          if (
            !o.shattered &&
            o.kind !== 'aegis_relic' &&
            o.kind !== 'charge_octahedron'
          ) {
            if (o.y < highestBarrierY) highestBarrierY = o.y;
          }
        }

        // Wait until the topmost barrier of the previous wave clears enough responsive vertical room
        // so the player can always move and rotate the Astrolabe Ring freely on any device
        if (highestBarrierY < baseSpawnY + minInterWaveGap) {
          sim.waveTimer = 0.06;
        } else {
          const newObs = spawnWave(
            baseSpawnY,
            layout,
            curSectorNum,
            sim.runMode,
            sim.waveIndex,
            sim.charges,
          );
          sim.obstacles.push(...newObs);
          sim.waveIndex += 1;

          const paceReduction =
            sim.runMode === 'sector_infinite'
              ? Math.min(0.38, (sim.infiniteLevel - 1) * 0.048)
              : sim.runMode === 'chromatic_infinite'
                ? Math.min(0.38, sim.waveIndex * 0.012)
                : 0;
          const responsiveSpacingFloor = Math.max(
            1.24,
            minInterWaveGap / Math.max(80, pixelScrollSpeed),
          );
          const spacing =
            Math.max(
              responsiveSpacingFloor,
              sector.waveSpacingSec * 1.12 - paceReduction,
            ) * (assistActive ? 1.12 : 1.0);
          sim.waveTimer = spacing;
        }
      }

      // Periodic 10s Aegis Invincibility Relic spawn (every 16-22s across all sectors & Infinite)
      sim.aegisSpawnTimer -= dt;
      if (sim.aegisSpawnTimer <= 0) {
        const relicAlreadyOnScreen = sim.obstacles.some(
          (o) => !o.shattered && o.kind === 'aegis_relic',
        );
        if (!relicAlreadyOnScreen) {
          sim.obstacles.push(spawnAegisRelic(layout, sim.obstacles));
        }
        sim.aegisSpawnTimer = 16 + Math.random() * 6;
      }
    }

    // --- 6. UPDATE OBSTACLES (TOP-TO-BOTTOM DESCENT) ---
    for (const obs of sim.obstacles) {
      obs.y += pixelScrollSpeed * dt;
      if (obs.bobAmp > 0) {
        const rawX =
          obs.baseX +
          Math.sin(sim.elapsedSec * obs.bobFreq + obs.bobPhase) * obs.bobAmp;
        obs.x = Math.max(
          layout.corridorLeft + 8,
          Math.min(layout.corridorRight - obs.width - 8, rawX),
        );
      }
      if (obs.telegraphTimer > 0) {
        obs.telegraphTimer = Math.max(0, obs.telegraphTimer - dt);
      }
      if (obs.deflectFlash > 0) {
        obs.deflectFlash = Math.max(0, obs.deflectFlash - dt);
      }
      if (obs.aegisDeflectCooldown > 0) {
        obs.aegisDeflectCooldown = Math.max(0, obs.aegisDeflectCooldown - dt);
      }
    }

    // --- 7. UPDATE UPWARD HARMONIC BOLTS & SHATTER COLLISIONS ---
    let pointsEarned = 0;
    let shattersThisTick = 0;
    const horizontalAssistPad =
      ((touch.usingTouch ? (getConfig('aimAssistHorizontalPx') as number) : 0) +
        (assistActive ? 12 : 0)) *
      layout.scale;

    for (const bolt of sim.bolts) {
      if (!bolt.alive) continue;
      bolt.y += bolt.vy * dt;
      if (bolt.y + bolt.height * 0.5 < -40) {
        bolt.alive = false;
        continue;
      }

      const baseBx1 = bolt.x - bolt.width * 0.45;
      const baseBx2 = bolt.x + bolt.width * 0.45;
      const by1 = bolt.y - bolt.height * 0.48;
      const by2 = bolt.y + bolt.height * 0.45;

      for (const obs of sim.obstacles) {
        // Harmonic Bolts pass cleanly OVER Aegis Relics (must be collected via direct core touch!)
        if (obs.shattered || obs.kind === 'aegis_relic') continue;
        // Apply horizontal aim assist only to shatterable targets so shots never clip adjacent monoliths
        const padX = obs.kind === 'obsidian_monolith' ? 0 : horizontalAssistPad;
        if (
          baseBx2 + padX >= obs.x &&
          baseBx1 - padX <= obs.x + obs.width &&
          by2 >= obs.y &&
          by1 <= obs.y + obs.height
        ) {
          if (obs.kind === 'obsidian_monolith') {
            // Indestructible: deflect bolt with crimson sparks off bottom edge
            bolt.alive = false;
            obs.deflectFlash = 0.22;
            sim.particles.push(
              ...createDeflectSparks(
                bolt.x,
                obs.y + obs.height,
                THEME.crimson,
              ),
            );
            gameAudio.playShieldBlock();
            break;
          }

          if (
            (obs.kind === 'solar_prism_lock' && bolt.kind !== 'solar') ||
            (obs.kind === 'lunar_prism_lock' && bolt.kind !== 'lunar')
          ) {
            // Wrong chromatic core bolt: deflect harmlessly with sparks & subtle metallic clink
            bolt.alive = false;
            obs.deflectFlash = 0.3;
            const c = getObstacleColors(obs.kind);
            sim.particles.push(
              ...createDeflectSparks(bolt.x, obs.y + obs.height, c.glow),
            );
            gameAudio.playTone({
              type: 'triangle',
              freq: 920,
              freqTo: 540,
              dur: 0.09,
              gain: 0.09,
            });
            gameAudio.playShieldBlock();
            sim.callouts.push({
              x: obs.x + obs.width * 0.5,
              y: obs.y + obs.height + 16 * layout.scale,
              vy: -55,
              text:
                obs.kind === 'solar_prism_lock' ? 'SOLAR ONLY!' : 'LUNAR ONLY!',
              color: c.glow,
              life: 0,
              maxLife: 0.65,
              scale: Math.max(0.72, 0.86 * layout.scale),
            });
            break;
          }

          // Valid Shatter! (Violet Prism Gate, Matching Chromatic Lock, or Charge Node)
          bolt.alive = false;
          obs.shattered = true;
          shattersThisTick += 1;
          sim.shattersThisRun += 1;
          sim.streak += 1;
          if (sim.streak > sim.bestRunStreak) sim.bestRunStreak = sim.streak;
          const maxMult = getConfig('maxStreakMultiplier') as number;
          sim.multiplier = Math.min(maxMult, 1 + Math.floor(sim.streak / 3));

          const colors = getObstacleColors(obs.kind);
          sim.particles.push(
            ...createShatterParticles(
              obs.x,
              obs.y,
              obs.width,
              obs.height,
              colors.main,
              colors.glow,
              obs.kind === 'charge_octahedron' ? 20 : 26,
            ),
          );

          if (obs.kind === 'charge_octahedron') {
            const refill = getConfig('chargeNodeRefill') as number;
            sim.charges = Math.min(sim.maxCharges, sim.charges + refill);
            const pts =
              (getConfig('scorePerChargeNode') as number) * sim.multiplier;
            pointsEarned += pts;
            gameAudio.playPowerupChime();
            sim.callouts.push({
              x: obs.x + obs.width * 0.5,
              y: obs.y + obs.height * 0.3,
              vy: -68,
              text: `+${refill} CHARGE  +${pts}`,
              color: THEME.chargeCyan,
              life: 0,
              maxLife: 0.9,
              scale: Math.max(0.8, 1.0 * layout.scale),
            });
          } else {
            const basePts =
              obs.kind === 'violet_prism_gate'
                ? (getConfig('scorePerPrismGate') as number)
                : (getConfig('scorePerChromaticLock') as number);
            const pts = basePts * sim.multiplier;
            pointsEarned += pts;

            // Crystalline glass shatter + pitch-escalating harmonic chime!
            gameAudio.playSwordClash();
            const noteIdx = Math.min(
              HARMONIC_CHIME_NOTES.length - 1,
              Math.max(0, sim.streak - 1),
            );
            gameAudio.playTone({
              type: 'sine',
              freq: HARMONIC_CHIME_NOTES[noteIdx],
              dur: 0.24,
              gain: 0.08,
            });

            sim.callouts.push({
              x: obs.x + obs.width * 0.5,
              y: obs.y + obs.height * 0.4,
              vy: -64,
              text:
                sim.multiplier > 1 ? `+${pts} (${sim.multiplier}x)` : `+${pts}`,
              color: colors.glow,
              life: 0,
              maxLife: 0.8,
              scale: Math.max(
                0.76,
                (sim.multiplier >= 3 ? 1.1 : 0.94) * layout.scale,
              ),
            });
          }
          break;
        }
      }
    }

    if (shattersThisTick >= 2) {
      // Heavy simultaneous dual-shatter juice: 25ms micro hit-stop + celebratory chime
      sim.hitStopTimer = 0.025;
      if (!saveDataRef.current.reducedShake) {
        sim.shakeTimer = Math.max(sim.shakeTimer, 0.16);
        sim.shakeIntensity = Math.max(sim.shakeIntensity, 7);
      }
    } else if (shattersThisTick === 1 && !saveDataRef.current.reducedShake) {
      sim.shakeTimer = Math.max(sim.shakeTimer, 0.1);
      sim.shakeIntensity = Math.max(sim.shakeIntensity, 3.5);
    }

    // --- 8. PLAYER CORE COLLISIONS & 10s AEGIS RELIC INVINCIBILITY ---
    sim.hitInvulnTimer = Math.max(0, sim.hitInvulnTimer - dt);
    sim.aegisInvulnTimer = Math.max(0, sim.aegisInvulnTimer - dt);

    const coresPos = getCorePositions(sim, layout);
    const corePoints = [
      {x: coresPos.solarX, y: coresPos.solarY},
      {x: coresPos.lunarX, y: coresPos.lunarY},
    ];
    const hitRadius = assistActive
      ? layout.coreRadius * 0.82
      : layout.coreRadius * 0.92;
    const isHitOrFlipInvuln =
      sim.hitInvulnTimer > 0 || sim.flipInvulnTimer > 0;
    const hasAegisInvincibility = sim.aegisInvulnTimer > 0;

    let playerWasHit = false;

    for (const obs of sim.obstacles) {
      if (obs.shattered) continue;

      // Direct Core Touch Collection of 10-Second Aegis Invincibility Relic
      if (obs.kind === 'aegis_relic') {
        const pickupR = hitRadius + (assistActive ? 14 : 6) * layout.scale;
        const touched = corePoints.some((c) =>
          circleIntersectsRect(
            c.x,
            c.y,
            pickupR,
            obs.x,
            obs.y,
            obs.width,
            obs.height,
          ),
        );
        if (touched) {
          obs.shattered = true;
          const aegisSec = getConfig('aegisInvincibilitySec') as number;
          sim.aegisInvulnTimer = aegisSec;
          const pts = 200 * sim.multiplier;
          pointsEarned += pts;
          gameAudio.playPowerupChime();
          gameAudio.playTone({
            type: 'sine',
            freq: 1318.51,
            freqTo: 1760,
            dur: 0.28,
            gain: 0.09,
          });
          sim.particles.push(
            ...createShatterParticles(
              obs.x,
              obs.y,
              obs.width,
              obs.height,
              THEME.aegisPearl,
              THEME.aegisGold,
              24,
            ),
          );
          sim.callouts.push({
            x: coresPos.cx,
            y: coresPos.cy - 46 * layout.scale,
            vy: -56,
            text: `AEGIS INVINCIBLE · ${Math.round(aegisSec)}s`,
            color: THEME.aegisGold,
            life: 0,
            maxLife: 1.15,
            scale: Math.max(0.84, 1.05 * layout.scale),
          });
        }
        continue;
      }

      // Safe pickup of Octahedron Charge Nodes on core contact
      if (obs.kind === 'charge_octahedron') {
        const pickupR = hitRadius + (assistActive ? 16 : 6) * layout.scale;
        const touched = corePoints.some((c) =>
          circleIntersectsRect(
            c.x,
            c.y,
            pickupR,
            obs.x,
            obs.y,
            obs.width,
            obs.height,
          ),
        );
        if (touched) {
          obs.shattered = true;
          const refill = getConfig('chargeNodeRefill') as number;
          sim.charges = Math.min(sim.maxCharges, sim.charges + refill);
          sim.streak += 1;
          const maxMult = getConfig('maxStreakMultiplier') as number;
          sim.multiplier = Math.min(maxMult, 1 + Math.floor(sim.streak / 3));
          const pts =
            (getConfig('scorePerChargeNode') as number) * sim.multiplier;
          pointsEarned += pts;
          gameAudio.playPowerupChime();
          const colors = getObstacleColors(obs.kind);
          sim.particles.push(
            ...createShatterParticles(
              obs.x,
              obs.y,
              obs.width,
              obs.height,
              colors.main,
              colors.glow,
              18,
            ),
          );
          sim.callouts.push({
            x: obs.x + obs.width * 0.5,
            y: obs.y,
            vy: -65,
            text: `+${refill} CHARGE`,
            color: THEME.chargeCyan,
            life: 0,
            maxLife: 0.85,
            scale: Math.max(0.78, 0.96 * layout.scale),
          });
        }
        continue;
      }

      // Slight inset on barrier hitboxes for fair grazing feel
      const insetX = obs.width * 0.08;
      const insetY = obs.height * 0.05;
      const hitCore = corePoints.find((c) =>
        circleIntersectsRect(
          c.x,
          c.y,
          hitRadius,
          obs.x + insetX,
          obs.y + insetY,
          Math.max(4, obs.width - insetX * 2),
          Math.max(4, obs.height - insetY * 2),
        ),
      );

      if (!hitCore) continue;

      // 10s Aegis Invincibility: zero damage, preserve Focus Streak, prismatic-gold deflection sparks!
      if (hasAegisInvincibility) {
        if (obs.aegisDeflectCooldown <= 0) {
          obs.aegisDeflectCooldown = 0.42;
          obs.deflectFlash = 0.25;
          sim.particles.push(...createAegisDeflectSparks(hitCore.x, hitCore.y));
          gameAudio.playTone({
            type: 'sine',
            freq: 1174.66,
            freqTo: 1567.98,
            dur: 0.14,
            gain: 0.08,
          });
        }
        continue;
      }

      if (isHitOrFlipInvuln) continue;

      playerWasHit = true;
      break;
    }

    if (playerWasHit) {
      sim.integrity = Math.max(0, sim.integrity - 1);
      sim.streak = 0;
      sim.multiplier = 1;
      sim.hitInvulnTimer = assistActive
        ? (getConfig('hitInvulnSec') as number) * 1.45
        : (getConfig('hitInvulnSec') as number);
      sim.recoilY = 14;

      if (!saveDataRef.current.reducedShake) {
        sim.shakeTimer = 0.28;
        sim.shakeIntensity = 12;
      }

      gameAudio.playMeleePunch();
      gameAudio.playChiptuneExplosion();

      // Fairness tool: clear overlapping immediate hazards around the ring so a single hit never chain-kills
      const ringTop = coresPos.cy - coresPos.orbitR - 95 * layout.verticalScale;
      const ringBottom =
        coresPos.cy + coresPos.orbitR + 68 * layout.verticalScale;
      for (const obs of sim.obstacles) {
        if (
          !obs.shattered &&
          obs.kind !== 'charge_octahedron' &&
          obs.kind !== 'aegis_relic' &&
          obs.y + obs.height >= ringTop &&
          obs.y <= ringBottom
        ) {
          obs.shattered = true;
          const colors = getObstacleColors(obs.kind);
          sim.particles.push(
            ...createShatterParticles(
              obs.x,
              obs.y,
              obs.width,
              obs.height,
              colors.main,
              THEME.crimson,
              14,
            ),
          );
        }
      }

      sim.callouts.push({
        x: coresPos.cx,
        y: coresPos.cy - 48 * layout.scale,
        vy: -55,
        text: 'AEGIS IMPACT!',
        color: THEME.crimson,
        life: 0,
        maxLife: 0.9,
        scale: Math.max(0.85, 1.1 * layout.scale),
      });

      if (sim.integrity <= 0) {
        const finalScore =
          gameStateRef.current.score + pointsEarned + levelUpBonusPoints;
        const distMeters = Math.floor(sim.distanceTraveled / 20);
        updateSavedRecords(
          finalScore,
          null,
          sim.runMode,
          sim.bestRunStreak,
          distMeters,
          sim.infiniteLevel,
          curSectorNum,
        );
        recordRunHistory('GAME OVER', finalScore, sim, curSectorNum);
        syncHudFromSim(sim);
        setGameState((prev) => ({
          ...prev,
          score: finalScore,
          lives: 0,
          status: 'GAME_OVER',
        }));
        return;
      } else {
        setGameState((prev) => ({
          ...prev,
          score: prev.score + pointsEarned + levelUpBonusPoints,
          lives: sim.integrity,
        }));
        pointsEarned = 0;
        levelUpBonusPoints = 0;
      }
    }

    // Distance trickle score (+1 per ~28px) so forward progress always rewards survival
    const distancePoints = Math.floor(logicalScrollSpeed * dt * 0.04);
    const totalAddedPoints = pointsEarned + levelUpBonusPoints + distancePoints;
    if (totalAddedPoints > 0) {
      setGameState((prev) => ({...prev, score: prev.score + totalAddedPoints}));
    }

    // Cleanup offscreen / spent entities
    sim.obstacles = sim.obstacles.filter(
      (o) => !o.shattered && o.y < layout.height + 90,
    );
    sim.bolts = sim.bolts.filter((b) => b.alive);

    // Update screen shake & particles
    if (sim.shakeTimer > 0) {
      sim.shakeTimer = Math.max(0, sim.shakeTimer - dt);
    }
    updateParticlesAndCallouts(sim, dt);

    // Throttled HUD sync (~16 Hz)
    hudSyncAccumRef.current += dt;
    if (hudSyncAccumRef.current >= 0.06) {
      hudSyncAccumRef.current = 0;
      syncHudFromSim(sim);
    }
  };

  const updateParticlesAndCallouts = (sim: SimState, dt: number) => {
    for (let i = sim.particles.length - 1; i >= 0; i--) {
      const p = sim.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        sim.particles.splice(i, 1);
        continue;
      }
      if (p.shape === 'ring') {
        p.size += 360 * dt;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.pow(0.28, dt);
        p.vy *= Math.pow(0.28, dt);
        p.angle += p.vAngle * dt;
      }
      p.alpha = Math.max(0, 1 - p.life / p.maxLife);
    }

    for (let i = sim.callouts.length - 1; i >= 0; i--) {
      const c = sim.callouts[i];
      c.life += dt;
      if (c.life >= c.maxLife) {
        sim.callouts.splice(i, 1);
        continue;
      }
      c.y += c.vy * dt;
    }
  };

  // --- MAIN CANVAS RENDER ---
  const draw = (ctx: CanvasRenderingContext2D) => {
    const layout = layoutRef.current;
    const {
      width: W,
      height: H,
      corridorLeft,
      corridorRight,
      scale,
    } = layout;

    prepareCanvas(ctx, W, H);
    ctx.clearRect(0, 0, W, H);

    const sim = simRef.current;

    ctx.save();
    // Apply subtle camera shake if active and not disabled
    if (sim.shakeTimer > 0 && !saveDataRef.current.reducedShake) {
      const decay = sim.shakeTimer / 0.28;
      const mag = sim.shakeIntensity * Math.min(1, decay) * scale;
      const ox = (Math.random() * 2 - 1) * mag;
      const oy = (Math.random() * 2 - 1) * mag;
      ctx.translate(ox, oy);
    }

    // 1. Seamless Downward-Scrolling Parallax Astral Observatory Backdrop (aspect-preserving cover)
    const bgImg = assets['observatory_backdrop'];
    if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
      const bgAspect = getConfig('assetBackdropAspectRatio') as number;
      // Cover full width/height without stretching or distorting the Observatory artwork
      const tileH = Math.max(H, Math.round(W / bgAspect));
      const tileW = Math.max(W, Math.round(tileH * bgAspect));
      const tileX = Math.round((W - tileW) * 0.5);
      const yOff = ((sim.bgScrollY % (tileH * 2)) + tileH * 2) % (tileH * 2);
      for (let k = -2; k <= 0; k++) {
        const tileTop = yOff + k * tileH;
        if (tileTop >= H || tileTop + tileH <= 0) continue;
        const flipY = ((k % 2) + 2) % 2 === 1;
        ctx.save();
        if (flipY) {
          ctx.translate(0, tileTop + tileH);
          ctx.scale(1, -1);
          ctx.drawImage(bgImg, tileX, 0, tileW, tileH);
        } else {
          ctx.drawImage(bgImg, tileX, tileTop, tileW, tileH);
        }
        ctx.restore();
      }
      // Soft indigo atmospheric veil for crisp foreground contrast
      ctx.fillStyle = 'rgba(11, 16, 32, 0.34)';
      ctx.fillRect(0, 0, W, H);
    } else {
      // Procedural glassmorphic Astral Observatory fallback
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#0b1020');
      grad.addColorStop(0.5, '#16203b');
      grad.addColorStop(1, '#0b1020');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }

    // Drifting ambient observatory starlight motes across full canvas
    for (const s of sim.stars) {
      ctx.fillStyle = `rgba(217, 179, 108, ${s.alpha})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, Math.max(0.5, s.r), 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Left & Right Luminous Vertical Astral Corridor Rails (framing full observatory scene)
    ctx.save();
    ctx.fillStyle = 'rgba(11, 16, 32, 0.42)';
    if (corridorLeft > 0) {
      ctx.fillRect(0, 0, corridorLeft, H);
    }
    if (corridorRight < W) {
      ctx.fillRect(corridorRight, 0, W - corridorRight, H);
    }

    // Filigree brass rail glow (shifts radiant pearl-gold while Aegis Invincibility is active!)
    const aegisActive = sim.aegisInvulnTimer > 0;
    ctx.strokeStyle = aegisActive
      ? 'rgba(253, 230, 138, 0.88)'
      : sim.multiplier >= 3
        ? 'rgba(246, 216, 139, 0.78)'
        : 'rgba(217, 179, 108, 0.48)';
    ctx.lineWidth = aegisActive ? 3 : 2.2;
    ctx.beginPath();
    ctx.moveTo(corridorLeft, 0);
    ctx.lineTo(corridorLeft, H);
    ctx.moveTo(corridorRight, 0);
    ctx.lineTo(corridorRight, H);
    ctx.stroke();

    // Inner glass edge highlight lines
    if (corridorLeft > 8) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(corridorLeft - 7, 0);
      ctx.lineTo(corridorLeft - 7, H);
      ctx.moveTo(corridorRight + 7, 0);
      ctx.lineTo(corridorRight + 7, H);
      ctx.stroke();
    }

    // Descending brass distance tick chevrons along left & right vertical rails
    const tickSpacing = Math.max(54, Math.round(96 * layout.verticalScale));
    const tickOffset = (sim.bgScrollY * 2.2) % tickSpacing;
    ctx.strokeStyle = 'rgba(217, 179, 108, 0.24)';
    ctx.lineWidth = 1.5;
    const tickLen = Math.min(12, Math.max(5, corridorLeft - 2));
    for (
      let ty = tickOffset - tickSpacing;
      ty < H + tickSpacing;
      ty += tickSpacing
    ) {
      ctx.beginPath();
      ctx.moveTo(corridorLeft - tickLen, ty);
      ctx.lineTo(corridorLeft, ty);
      ctx.moveTo(corridorRight, ty);
      ctx.lineTo(corridorRight + tickLen, ty);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Faint Upward Aim Sightlines from Both Cores (12 o'clock)
    const {cx, cy, orbitR, solarX, solarY, lunarX, lunarY} = getCorePositions(
      sim,
      layout,
    );
    if (gameStateRef.current.status === 'PLAYING') {
      ctx.save();
      ctx.setLineDash([8 * scale, 10 * scale]);
      ctx.lineWidth = sim.multiplier >= 3 ? 1.8 : 1.25;

      const sGrad = ctx.createLinearGradient(solarX, solarY, solarX, 0);
      sGrad.addColorStop(0, 'rgba(245, 158, 11, 0.36)');
      sGrad.addColorStop(0.6, 'rgba(245, 158, 11, 0.13)');
      sGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.strokeStyle = sGrad;
      ctx.beginPath();
      ctx.moveTo(solarX, solarY - 18 * scale);
      ctx.lineTo(solarX, 0);
      ctx.stroke();

      const lGrad = ctx.createLinearGradient(lunarX, lunarY, lunarX, 0);
      lGrad.addColorStop(0, 'rgba(16, 185, 129, 0.36)');
      lGrad.addColorStop(0.6, 'rgba(16, 185, 129, 0.13)');
      lGrad.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.strokeStyle = lGrad;
      ctx.beginPath();
      ctx.moveTo(lunarX, lunarY - 18 * scale);
      ctx.lineTo(lunarX, 0);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Descending Obstacles, Aegis Relics & Top-Edge Approaching Wave Telegraphs
    for (const obs of sim.obstacles) {
      if (obs.shattered) continue;

      // Top-edge wave telegraph indicator cleanly below the top HUD bar before barrier enters viewport
      if (obs.y + obs.height < 8) {
        const c = getObstacleColors(obs.kind);
        const tx = Math.max(corridorLeft + 4, obs.x);
        const tw = Math.max(
          8,
          Math.min(obs.x + obs.width, corridorRight - 4) - tx,
        );
        ctx.save();
        ctx.fillStyle = c.glow;
        ctx.globalAlpha = obs.kind === 'aegis_relic' ? 0.95 : 0.78;
        ctx.fillRect(tx, 3, tw, obs.kind === 'aegis_relic' ? 7 : 5);
        ctx.restore();
        continue;
      }

      const img = assets[obs.kind];
      const colors = getObstacleColors(obs.kind);

      ctx.save();
      // Subtle translucent glass aura behind interactive prisms, charge nodes & Aegis Relics
      if (obs.kind !== 'obsidian_monolith') {
        ctx.shadowColor = colors.glow;
        ctx.shadowBlur =
          obs.kind === 'aegis_relic'
            ? 24
            : obs.kind === 'charge_octahedron'
              ? 18
              : 14;
      }

      if (obs.kind === 'aegis_relic') {
        // Radiant luminous pearl-gold halo + subtle pulsing ring so the Aegis Relic stands out immediately
        const rcx = obs.x + obs.width * 0.5;
        const rcy = obs.y + obs.height * 0.5;
        const pulse = 0.88 + 0.14 * Math.sin(sim.elapsedSec * 6.5);
        const haloR = Math.max(10, obs.width * 0.72 * pulse);

        const haloGrad = ctx.createRadialGradient(
          rcx,
          rcy,
          haloR * 0.15,
          rcx,
          rcy,
          haloR,
        );
        haloGrad.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
        haloGrad.addColorStop(0.55, 'rgba(253, 230, 138, 0.34)');
        haloGrad.addColorStop(1, 'rgba(253, 230, 138, 0)');
        ctx.fillStyle = haloGrad;
        ctx.beginPath();
        ctx.arc(rcx, rcy, haloR, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(254, 243, 199, 0.72)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(rcx, rcy, Math.max(6, obs.width * 0.58 * pulse), 0, Math.PI * 2);
        ctx.stroke();

        // Upright Aegis Relic sprite preserving 631:630 aspect ratio
        drawAsset(ctx, img, obs.x, obs.y, obs.width, obs.height, (fctx) => {
          fctx.fillStyle = THEME.aegisPearl;
          fctx.strokeStyle = THEME.aegisGold;
          fctx.lineWidth = 2.5;
          fctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI) / 3 - Math.PI / 2;
            const px = rcx + Math.cos(a) * obs.width * 0.45;
            const py = rcy + Math.sin(a) * obs.height * 0.45;
            if (i === 0) fctx.moveTo(px, py);
            else fctx.lineTo(px, py);
          }
          fctx.closePath();
          fctx.fill();
          fctx.stroke();
        });
      } else if (obs.kind === 'charge_octahedron') {
        // Charge Node remains upright
        drawAsset(ctx, img, obs.x, obs.y, obs.width, obs.height, (fctx) => {
          fctx.fillStyle = colors.main;
          fctx.strokeStyle = colors.glow;
          fctx.lineWidth = 3;
          fctx.fillRect(obs.x, obs.y, obs.width, obs.height);
          fctx.strokeRect(obs.x, obs.y, obs.width, obs.height);
        });
      } else {
        // Horizontal corridor barrier beams: rotate source vertical sprite by +Math.PI/2
        const ocx = obs.x + obs.width * 0.5;
        const ocy = obs.y + obs.height * 0.5;
        ctx.save();
        ctx.translate(ocx, ocy);
        ctx.rotate(Math.PI / 2);
        drawAsset(
          ctx,
          img,
          -obs.height * 0.5,
          -obs.width * 0.5,
          obs.height,
          obs.width,
          (fctx) => {
            fctx.fillStyle = colors.main;
            fctx.strokeStyle = colors.glow;
            fctx.lineWidth = 3;
            fctx.fillRect(
              -obs.height * 0.5,
              -obs.width * 0.5,
              obs.height,
              obs.width,
            );
            fctx.strokeRect(
              -obs.height * 0.5,
              -obs.width * 0.5,
              obs.height,
              obs.width,
            );
          },
        );
        ctx.restore();
      }

      // Deflect flash overlay when hit by wrong bolt, indestructible bounce, or Aegis shield deflection
      if (obs.deflectFlash > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.65, obs.deflectFlash * 2.2)})`;
        ctx.fillRect(obs.x, obs.y, obs.width, obs.height);
      }

      // Colorblind-safe crisp upright emblem badge on Chromatic Locks for instant readability
      if (obs.kind === 'solar_prism_lock' || obs.kind === 'lunar_prism_lock') {
        const badgeX = obs.x + obs.width * 0.5;
        const badgeY = obs.y + obs.height * 0.5;
        ctx.shadowBlur = 10;
        ctx.shadowColor = colors.glow;
        if (obs.kind === 'solar_prism_lock') {
          drawStarburstSigil(
            ctx,
            badgeX,
            badgeY,
            Math.max(7, 11 * scale),
            THEME.solarGlow,
          );
        } else {
          drawConcentricSigil(
            ctx,
            badgeX,
            badgeY,
            Math.max(6, 9.5 * scale),
            THEME.lunarGlow,
          );
        }
      }
      ctx.restore();
    }

    // 5. Harmonic Bolts (Faceted Diamonds Flying Straight Upward, rotated -Math.PI/2)
    for (const bolt of sim.bolts) {
      if (!bolt.alive) continue;
      const imgKey =
        bolt.kind === 'solar' ? 'harmonic_bolt_solar' : 'harmonic_bolt_lunar';
      const glow = bolt.kind === 'solar' ? THEME.solar : THEME.lunar;
      ctx.save();
      ctx.shadowColor = glow;
      ctx.shadowBlur = bolt.empowered ? 20 : 12;
      ctx.translate(bolt.x, bolt.y);
      ctx.rotate(-Math.PI / 2);
      drawAsset(
        ctx,
        assets[imgKey],
        -bolt.height * 0.5,
        -bolt.width * 0.5,
        bolt.height,
        bolt.width,
        (fctx) => {
          fctx.fillStyle = glow;
          fctx.beginPath();
          fctx.moveTo(bolt.height * 0.5, 0);
          fctx.lineTo(0, -bolt.width * 0.45);
          fctx.lineTo(-bolt.height * 0.5, 0);
          fctx.lineTo(0, bolt.width * 0.45);
          fctx.closePath();
          fctx.fill();
        },
      );
      ctx.restore();
    }

    // 6. Astrolabe Ring, Aegis Invincibility Aura & Luminous Orbital Ribbons
    ctx.save();
    // Invulnerability blink shimmer after shield hit (skip blinking while Aegis Invincibility is active)
    if (sim.hitInvulnTimer > 0 && !aegisActive) {
      const pulse = 0.45 + 0.55 * Math.abs(Math.sin(sim.elapsedSec * 24));
      ctx.globalAlpha = pulse;
    }

    // Iridescent pearl-gold 10-second Aegis Invincibility Aura around Astrolabe Ring
    const aegisTotalSec = Math.max(
      1,
      getConfig('aegisInvincibilitySec') as number,
    );
    let aegisPulseAlpha = 0;
    if (aegisActive) {
      const expiring = sim.aegisInvulnTimer <= 2.5;
      aegisPulseAlpha = expiring
        ? 0.28 + 0.62 * Math.abs(Math.sin(sim.elapsedSec * 22))
        : 0.62 + 0.25 * Math.sin(sim.elapsedSec * 7);

      ctx.save();
      const auraR = Math.max(10, orbitR + 22 * scale);
      const auraGrad = ctx.createRadialGradient(
        cx,
        cy,
        Math.max(4, orbitR * 0.65),
        cx,
        cy,
        auraR,
      );
      auraGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      auraGrad.addColorStop(
        0.72,
        `rgba(253, 230, 138, ${(aegisPulseAlpha * 0.26).toFixed(3)})`,
      );
      auraGrad.addColorStop(
        0.92,
        `rgba(248, 250, 252, ${(aegisPulseAlpha * 0.34).toFixed(3)})`,
      );
      auraGrad.addColorStop(1, 'rgba(253, 230, 138, 0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, auraR, 0, Math.PI * 2);
      ctx.fill();

      // Countdown protective ring arc around the Astrolabe Ring
      const aegisFrac = Math.max(
        0,
        Math.min(1, sim.aegisInvulnTimer / aegisTotalSec),
      );
      ctx.strokeStyle = `rgba(254, 249, 195, ${Math.min(1, aegisPulseAlpha + 0.15).toFixed(3)})`;
      ctx.lineWidth = Math.max(2.5, 4 * scale);
      ctx.shadowColor = THEME.aegisGold;
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(
        cx,
        cy,
        Math.max(0, orbitR + 9 * scale),
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * aegisFrac,
      );
      ctx.stroke();
      ctx.restore();
    }

    // Outer filigree brass Astrolabe Ring
    const radiantRing = sim.multiplier >= 3 || aegisActive;
    ctx.strokeStyle = aegisActive
      ? 'rgba(254, 243, 199, 0.92)'
      : radiantRing
        ? 'rgba(246, 216, 139, 0.85)'
        : 'rgba(217, 179, 108, 0.48)';
    ctx.lineWidth = radiantRing ? 3.2 : 2.1;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(0, orbitR), 0, Math.PI * 2);
    ctx.stroke();

    // Inner delicate frosted concentric guide ring
    ctx.strokeStyle = radiantRing
      ? 'rgba(253, 230, 138, 0.32)'
      : 'rgba(148, 163, 184, 0.2)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(0, orbitR - 10 * scale), 0, Math.PI * 2);
    ctx.stroke();

    // Degree tick marks etched around the Astrolabe Ring
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(sim.angle * 0.25);
    ctx.strokeStyle = radiantRing
      ? 'rgba(253, 230, 138, 0.55)'
      : 'rgba(217, 179, 108, 0.35)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const inner = i % 6 === 0 ? orbitR - 7 * scale : orbitR - 3.5 * scale;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
      ctx.lineTo(
        Math.cos(a) * (orbitR + 2 * scale),
        Math.sin(a) * (orbitR + 2 * scale),
      );
      ctx.stroke();
    }
    ctx.restore();

    // Center Astrolabe Pivot & Phase Flip Cooldown Ring
    const pivotR = Math.max(9, 13 * scale);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.strokeStyle = aegisActive ? THEME.aegisGold : THEME.brass;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, pivotR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const flipCdMax = Math.max(0.1, getConfig('phaseFlipCooldown') as number);
    const flipReadyRatio = 1 - Math.min(1, sim.flipCooldown / flipCdMax);
    ctx.strokeStyle =
      flipReadyRatio >= 1 ? THEME.brassBright : 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.arc(
      cx,
      cy,
      pivotR + 4.5 * scale,
      -Math.PI / 2,
      -Math.PI / 2 + Math.PI * 2 * flipReadyRatio,
    );
    ctx.stroke();

    // Connecting tether beam between Solar and Lunar Cores
    const tetherGrad = ctx.createLinearGradient(solarX, solarY, lunarX, lunarY);
    tetherGrad.addColorStop(0, 'rgba(245, 158, 11, 0.55)');
    tetherGrad.addColorStop(
      0.5,
      aegisActive ? 'rgba(254, 243, 199, 0.55)' : 'rgba(217, 179, 108, 0.16)',
    );
    tetherGrad.addColorStop(1, 'rgba(16, 185, 129, 0.55)');
    ctx.strokeStyle = tetherGrad;
    ctx.lineWidth = aegisActive ? 2.6 : 1.9;
    ctx.beginPath();
    ctx.moveTo(solarX, solarY);
    ctx.lineTo(lunarX, lunarY);
    ctx.stroke();

    // Phase Flip iridescent swap halo
    if (sim.flipVisualTimer > 0) {
      const t = sim.flipVisualTimer / 0.26;
      ctx.strokeStyle = `rgba(255, 255, 255, ${t * 0.75})`;
      ctx.lineWidth = 5 * t;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(0, orbitR), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Decaying Luminous Orbital Trails
    drawRibbonTrail(ctx, sim.solarTrail, THEME.solar, scale);
    drawRibbonTrail(ctx, sim.lunarTrail, THEME.lunar, scale);

    // Solar Core (exact aspect ratio from constants.ts, scaled responsively)
    const solarW = (getConfig('assetSolarCoreWidth') as number) * scale;
    const solarH = (getConfig('assetSolarCoreHeight') as number) * scale;
    ctx.save();
    ctx.shadowColor = aegisActive ? THEME.aegisGold : THEME.solar;
    ctx.shadowBlur = sim.muzzleFlash > 0 ? 28 : 16;
    drawAsset(
      ctx,
      assets['solar_core'],
      solarX - solarW * 0.5,
      solarY - solarH * 0.5,
      solarW,
      solarH,
      (fctx) => {
        fctx.fillStyle = THEME.solar;
        fctx.beginPath();
        fctx.arc(solarX, solarY, Math.max(4, solarW * 0.45), 0, Math.PI * 2);
        fctx.fill();
      },
    );
    if (aegisActive) {
      ctx.strokeStyle = `rgba(254, 249, 195, ${Math.min(1, aegisPulseAlpha + 0.18).toFixed(3)})`;
      ctx.lineWidth = Math.max(2, 2.8 * scale);
      ctx.beginPath();
      ctx.arc(solarX, solarY, Math.max(6, solarW * 0.62), 0, Math.PI * 2);
      ctx.stroke();
    }
    if (sim.muzzleFlash > 0) {
      const mr = Math.max(0, (14 + (0.14 - sim.muzzleFlash) * 110) * scale);
      ctx.strokeStyle = `rgba(253, 230, 138, ${sim.muzzleFlash / 0.14})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(solarX, solarY - 14 * scale, mr, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Lunar Core (exact aspect ratio from constants.ts, scaled responsively)
    const lunarW = (getConfig('assetLunarCoreWidth') as number) * scale;
    const lunarH = (getConfig('assetLunarCoreHeight') as number) * scale;
    ctx.save();
    ctx.shadowColor = aegisActive ? THEME.aegisGold : THEME.lunar;
    ctx.shadowBlur = sim.muzzleFlash > 0 ? 28 : 16;
    drawAsset(
      ctx,
      assets['lunar_core'],
      lunarX - lunarW * 0.5,
      lunarY - lunarH * 0.5,
      lunarW,
      lunarH,
      (fctx) => {
        fctx.fillStyle = THEME.lunar;
        fctx.beginPath();
        fctx.arc(lunarX, lunarY, Math.max(4, lunarH * 0.42), 0, Math.PI * 2);
        fctx.fill();
      },
    );
    if (aegisActive) {
      ctx.strokeStyle = `rgba(254, 249, 195, ${Math.min(1, aegisPulseAlpha + 0.18).toFixed(3)})`;
      ctx.lineWidth = Math.max(2, 2.8 * scale);
      ctx.beginPath();
      ctx.arc(lunarX, lunarY, Math.max(6, lunarH * 0.6), 0, Math.PI * 2);
      ctx.stroke();
    }
    if (sim.muzzleFlash > 0) {
      const mr = Math.max(0, (14 + (0.14 - sim.muzzleFlash) * 110) * scale);
      ctx.strokeStyle = `rgba(110, 231, 183, ${sim.muzzleFlash / 0.14})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(lunarX, lunarY - 14 * scale, mr, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    ctx.restore(); // End Astrolabe alpha/group

    // 7. Crystalline Shatter Shards, Sparks & Shockwaves
    for (const p of sim.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
      if (p.shape === 'ring') {
        ctx.strokeStyle = p.glowColor;
        ctx.lineWidth = 3 * p.alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0, p.size), 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.shape === 'spark') {
        ctx.fillStyle = p.glowColor;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, p.size * 0.45), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = p.glowColor;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size * 0.55, 0);
        ctx.lineTo(0, p.size * 0.85);
        ctx.lineTo(-p.size * 0.55, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 8. Floating Score / Combo / Charge Callouts
    for (const c of sim.callouts) {
      const alpha = Math.max(0, 1 - c.life / c.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${Math.max(13, Math.round(20 * c.scale))}px "Outfit", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(11, 16, 32, 0.78)';
      ctx.fillText(c.text, c.x + 2, c.y + 2);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, c.x, c.y);
      ctx.restore();
    }

    // 9. Low Integrity (1 shield remaining) rhythmic warm warning vignette
    if (
      gameStateRef.current.status === 'PLAYING' &&
      sim.integrity === 1 &&
      !aegisActive
    ) {
      const pulse = 0.14 + 0.12 * Math.sin(sim.elapsedSec * 5.2);
      const vig = ctx.createRadialGradient(
        W * 0.5,
        H * 0.5,
        Math.max(10, Math.min(W, H) * 0.35),
        W * 0.5,
        H * 0.5,
        Math.max(20, Math.max(W, H) * 0.65),
      );
      vig.addColorStop(0, 'rgba(244, 63, 94, 0)');
      vig.addColorStop(1, `rgba(244, 63, 94, ${pulse.toFixed(3)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.restore(); // End camera shake transform
  };

  // --- REF-CACHED GAME LOOP ---
  const updateRef = useRef(update);
  const drawRef = useRef(draw);
  updateRef.current = update;
  drawRef.current = draw;

  useEffect(() => {
    let raf = 0;
    const loop = (time: number) => {
      // --- GLOBAL ESC / P PAUSE & BACK HANDLING ---
      const cancelPressed = Boolean(inputRef.current?.actions.cancel);
      const pauseKeyPressed = extraKeysRef.current.pause;

      if (cancelPressed && !lastCancelRef.current) {
        const currentStatus = gameStateRef.current.status;
        if (isLeaderboardOpenRef.current) {
          setIsLeaderboardOpen(false);
        } else if (isHowToPlayOpenRef.current) {
          setIsHowToPlayOpen(false);
        } else if (isSectorSelectOpenRef.current) {
          setIsSectorSelectOpen(false);
        } else if (currentStatus === 'PLAYING') {
          if (isSectorBriefingOpenRef.current) {
            dismissSectorBriefing();
          } else {
            setIsGameMenuOpen((open) => !open);
          }
        } else if (currentStatus === 'START') {
          exitChat({}).catch(() => {});
        } else if (
          ['GAME_OVER', 'VICTORY', 'LEVEL_COMPLETE'].includes(currentStatus)
        ) {
          setGameState((prev) => ({...prev, status: 'START'}));
        }
      }
      lastCancelRef.current = cancelPressed;

      if (pauseKeyPressed && !wasPauseKeyRef.current) {
        if (gameStateRef.current.status === 'PLAYING') {
          if (isLeaderboardOpenRef.current) {
            setIsLeaderboardOpen(false);
          } else if (isHowToPlayOpenRef.current) {
            setIsHowToPlayOpen(false);
          } else if (!isSectorBriefingOpenRef.current) {
            setIsGameMenuOpen((open) => !open);
          }
        }
      }
      wasPauseKeyRef.current = pauseKeyPressed;

      // Allow Gamepad A / Start to dismiss Sector Rules Briefing Pop-Up cleanly
      if (
        gameStateRef.current.status === 'PLAYING' &&
        isSectorBriefingOpenRef.current &&
        !isGameMenuOpenRef.current &&
        !isHowToPlayOpenRef.current &&
        !isLeaderboardOpenRef.current
      ) {
        let padConfirm = false;
        try {
          const pads = navigator.getGamepads?.();
          if (pads) {
            for (const pad of pads) {
              if (!pad) continue;
              if (pad.buttons?.[0]?.pressed || pad.buttons?.[9]?.pressed) {
                padConfirm = true;
                break;
              }
            }
          }
        } catch {
          // Ignore gamepad sandbox errors
        }
        if (padConfirm && !wasPadBriefingDismissRef.current) {
          dismissSectorBriefing();
        }
        wasPadBriefingDismissRef.current = padConfirm;
      } else {
        wasPadBriefingDismissRef.current = false;
      }

      stepperRef.current?.(time, (dt) => updateRef.current(dt));

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) drawRef.current(ctx);

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [exitChat]);

  const handleMouseFire = useCallback(() => {
    if (gameStateRef.current.status !== 'PLAYING') return;
    if (
      isGameMenuOpenRef.current ||
      isHowToPlayOpenRef.current ||
      isSectorBriefingOpenRef.current ||
      isLeaderboardOpenRef.current
    ) {
      return;
    }
    extraKeysRef.current.mouseFireQueued = true;
  }, []);

  const handleMouseFlip = useCallback(() => {
    if (gameStateRef.current.status !== 'PLAYING') return;
    if (
      isGameMenuOpenRef.current ||
      isHowToPlayOpenRef.current ||
      isSectorBriefingOpenRef.current ||
      isLeaderboardOpenRef.current
    ) {
      return;
    }
    extraKeysRef.current.mouseFlipQueued = true;
  }, []);

  const isMusicPlaying =
    gameState.status === 'PLAYING' &&
    !isGameMenuOpen &&
    !isHowToPlayOpen &&
    !isLeaderboardOpen;

  const currentSectorDef = getSectorDef(gameState.level);
  const startBtnRef = useAutoFocus<HTMLButtonElement>(
    gameState.status === 'START' &&
      !autoStartPending &&
      assetsReady &&
      !isHowToPlayOpen &&
      !isSectorSelectOpen &&
      !isLeaderboardOpen,
  );
  const briefingBtnRef = useAutoFocus<HTMLButtonElement>(
    gameState.status === 'PLAYING' &&
      isSectorBriefingOpen &&
      !isGameMenuOpen &&
      !isHowToPlayOpen &&
      !isLeaderboardOpen,
  );
  const resumeBtnRef = useAutoFocus<HTMLButtonElement>(
    isGameMenuOpen && !isHowToPlayOpen && !isLeaderboardOpen,
  );
  const retryBtnRef = useAutoFocus<HTMLButtonElement>(
    !isLeaderboardOpen &&
      (gameState.status === 'GAME_OVER' ||
        gameState.status === 'VICTORY' ||
        gameState.status === 'LEVEL_COMPLETE'),
  );

  const toggleReducedShake = () => {
    gameAudio.playCrispClick();
    setSaveData((prev) => {
      const next = {...prev, reducedShake: !prev.reducedShake};
      persistSaveProgress(next);
      return next;
    });
  };

  return (
    <div
      className="fixed inset-0 w-screen h-dvh overflow-hidden touch-none flex flex-col bg-[#0b1020] text-slate-100 select-none"
      style={{fontFamily: THEME.bodyFont}}>
      {!assetsReady && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#070b1a] text-cyan-100 px-6 gap-6 overflow-hidden">
          {/* Ambient radial cosmic prism aura */}
          <div
            className="pointer-events-none absolute w-[420px] h-[420px] rounded-full opacity-45 blur-3xl"
            style={{
              background:
                'radial-gradient(circle, rgba(34,211,238,0.28) 0%, rgba(168,85,247,0.24) 45%, rgba(7,11,26,0) 75%)',
            }}
          />

          {/* Hypnotic Counter-Rotating Astral Mandala Loader */}
          <div className="relative w-40 h-40 sm:w-44 sm:h-44 flex items-center justify-center">
            {/* Ring 1: Outer cyan/violet astrolabe ring */}
            <div className="hypnotic-cw-slow absolute inset-0 rounded-full border-2 border-dashed border-cyan-300/60 shadow-[0_0_26px_rgba(34,211,238,0.28)]">
              <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-cyan-300 shadow-[0_0_12px_#22d3ee]" />
              <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-fuchsia-400 shadow-[0_0_12px_#e879f9]" />
            </div>

            {/* Ring 2: Counter-rotating indigo/fuchsia harmonic ring */}
            <div className="hypnotic-ccw-med absolute inset-4 rounded-full border-2 border-indigo-400/60 border-t-fuchsia-300 border-b-cyan-300/80 shadow-[0_0_22px_rgba(129,140,248,0.32)]">
              <span className="absolute top-1/2 -left-1.5 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-violet-300 shadow-[0_0_10px_#c4b5fd]" />
              <span className="absolute top-1/2 -right-1.5 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-cyan-300 shadow-[0_0_10px_#22d3ee]" />
            </div>

            {/* Ring 3: Fast rotating fuchsia/cyan prism ring */}
            <div className="hypnotic-cw-fast absolute inset-8 rounded-full border-2 border-fuchsia-400/65 border-l-cyan-300 border-r-indigo-300 shadow-[0_0_18px_rgba(232,121,249,0.35)]" />

            {/* Ring 4: Rapid inner diamond hypnotic vortex */}
            <div className="hypnotic-ccw-rapid absolute inset-12 rounded-xl border-2 border-violet-300/75 rotate-45 shadow-[0_0_16px_rgba(167,139,250,0.4)]" />

            {/* Ring 5: Inner counter-diamond */}
            <div className="hypnotic-cw-fast absolute inset-[54px] rounded-lg border border-cyan-200/85 shadow-[0_0_14px_rgba(165,243,252,0.5)]" />

            {/* Pulsing Astral Core */}
            <div className="hypnotic-pulse relative w-7 h-7 rounded-full bg-gradient-to-br from-cyan-200 via-indigo-300 to-fuchsia-400 shadow-[0_0_28px_rgba(192,132,252,0.88)]" />
          </div>

          {/* Title & Calibration Status */}
          <div className="relative flex flex-col items-center text-center gap-1">
            <h1
              className="text-2xl sm:text-3xl font-black tracking-[0.18em] bg-gradient-to-r from-cyan-300 via-indigo-300 to-fuchsia-400 bg-clip-text text-transparent"
              style={{fontFamily: THEME.displayFont}}>
              PRISM ORBIT
            </h1>
            <div className="text-xs sm:text-sm tracking-[0.2em] uppercase font-semibold text-fuchsia-200/85">
              Calibrating Astral Observatory...
            </div>
          </div>

          {/* Game Loading Progress Bar */}
          <div className="relative w-full max-w-xs sm:max-w-sm flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs font-bold tracking-wider uppercase">
              <span className="text-cyan-200/90">Loading Assets</span>
              <span className="text-fuchsia-200 tabular-nums font-black">
                {Math.round(displayProgress)}%
              </span>
            </div>

            <div className="relative w-full h-3.5 rounded-full bg-slate-950/95 border border-cyan-400/50 p-0.5 overflow-hidden shadow-[0_0_22px_rgba(34,211,238,0.22)]">
              <div
                className="relative h-full rounded-full bg-gradient-to-r from-cyan-400 via-indigo-400 to-fuchsia-400 transition-[width] duration-75 ease-out overflow-hidden shadow-[0_0_16px_rgba(192,132,252,0.7)]"
                style={{width: `${Math.max(2, Math.min(100, displayProgress))}%`}}>
                <div className="loader-bar-shimmer absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/65 to-transparent" />
              </div>
            </div>

            <div className="text-center text-[11px] text-indigo-200/75 font-medium tabular-nums">
              {loadedCount} / {totalCount} Astral Relics Synchronized
            </div>
          </div>
        </div>
      )}

      <BackgroundMusic
        url={BACKGROUND_MUSIC_URL}
        isPlaying={isMusicPlaying}
        isMuted={musicMuted}
        volume={getConfig('defaultMusicVolume') as number}
      />

      {/* COMPACT DEDICATED TOP HUD BAR (< 56px landscape, 0px horizontal overflow at 360px) */}
      <header className="w-full max-w-full overflow-x-hidden flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1 px-2 sm:px-3 py-1.5 bg-[#0f172a]/90 border-b border-amber-300/25 z-20 shrink-0">
        {/* Left/Center Telemetry Pills */}
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          {/* Aegis Integrity Pips */}
          <div
            className="flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-900/80 border border-rose-400/35 text-[10px] sm:text-xs whitespace-nowrap"
            title="Aegis Integrity">
            <Shield size={12} className="text-rose-400 shrink-0" />
            <div className="flex items-center gap-0.5">
              {Array.from({length: hud.maxIntegrity}).map((_, i) => (
                <span
                  key={i}
                  className={`inline-block w-2 h-2 rotate-45 rounded-[1px] transition-all ${
                    i < hud.integrity
                      ? 'bg-gradient-to-tr from-amber-400 to-rose-400 shadow-[0_0_6px_rgba(244,63,94,0.8)]'
                      : 'bg-slate-700/70'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Pulse Charges */}
          <div
            className="flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-900/80 border border-cyan-400/40 text-[10px] sm:text-xs font-bold whitespace-nowrap text-cyan-200"
            title="Pulse Charges">
            <Zap size={12} className="text-cyan-300 shrink-0" />
            <span>
              {hud.charges}
              <span className="text-slate-400 font-normal">/{hud.maxCharges}</span>
            </span>
            {hud.charges === 0 && (
              <span className="w-8 h-1.5 bg-slate-800 rounded-full overflow-hidden inline-block">
                <span
                  className="block h-full bg-cyan-400"
                  style={{width: `${Math.round(hud.rechargeProgress * 100)}%`}}
                />
              </span>
            )}
          </div>

          {/* Sector Progress / Sector Infinite Level / Chromatic Infinite */}
          <div
            className={`flex items-center gap-1.5 px-1.5 py-0.5 rounded-md bg-slate-900/80 border text-[10px] sm:text-xs font-semibold whitespace-nowrap ${
              hud.runMode === 'sector_infinite'
                ? 'border-purple-400/50 text-purple-100'
                : hud.runMode === 'chromatic_infinite'
                  ? 'border-emerald-400/50 text-emerald-100'
                  : 'border-amber-300/30 text-amber-100'
            }`}>
            {hud.runMode === 'sector_infinite' ? (
              <>
                <span className="font-bold text-purple-200">
                  S{gameState.level} ∞ · LVL {hud.infiniteLevel}
                </span>
                <span className="w-8 sm:w-12 h-1.5 bg-slate-800 rounded-full overflow-hidden inline-block">
                  <span
                    className="block h-full bg-gradient-to-r from-purple-400 to-cyan-300 transition-all"
                    style={{width: `${hud.progressPct}%`}}
                  />
                </span>
              </>
            ) : hud.runMode === 'chromatic_infinite' ? (
              <>
                <span className="font-bold text-emerald-200">
                  INF · L{hud.infiniteLevel}
                </span>
                <span className="text-cyan-300 font-bold">
                  {hud.distanceMeters}m
                </span>
              </>
            ) : (
              <>
                <span>S{gameState.level}</span>
                <span className="max-[400px]:hidden text-amber-300/80">
                  {hud.progressPct}%
                </span>
                <span className="w-10 sm:w-14 h-1.5 bg-slate-800 rounded-full overflow-hidden inline-block">
                  <span
                    className="block h-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all"
                    style={{width: `${hud.progressPct}%`}}
                  />
                </span>
              </>
            )}
          </div>

          {/* Score & Focus Streak */}
          <div className="flex items-center gap-1.5 px-1.5 py-0.5 rounded-md bg-slate-900/80 border border-purple-400/35 text-[10px] sm:text-xs font-bold whitespace-nowrap">
            <span className="text-slate-100">
              {gameState.score.toLocaleString()}
            </span>
            {hud.multiplier > 1 && (
              <span className="px-1 rounded bg-amber-400/25 text-amber-300 border border-amber-300/40 text-[10px]">
                {hud.multiplier}x
              </span>
            )}
          </div>

          {/* Active 10s Aegis Invincibility Countdown Pill */}
          {hud.aegisTimeLeft > 0 && (
            <div
              className={`flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] sm:text-xs font-extrabold whitespace-nowrap ${
                hud.aegisTimeLeft <= 2.5
                  ? 'bg-amber-400/30 border-amber-200 text-amber-100 animate-pulse'
                  : 'bg-amber-200/20 border-amber-200/75 text-amber-100 shadow-[0_0_10px_rgba(253,230,138,0.45)]'
              }`}
              title="Aegis Invincibility Remaining">
              <Sparkles size={11} className="text-amber-200 shrink-0" />
              <span>AEGIS {hud.aegisTimeLeft.toFixed(1)}s</span>
              <span className="max-[400px]:hidden w-8 h-1.5 bg-slate-900/80 rounded-full overflow-hidden inline-block">
                <span
                  className="block h-full bg-gradient-to-r from-amber-200 to-white"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(
                        (hud.aegisTimeLeft /
                          Math.max(
                            1,
                            getConfig('aegisInvincibilitySec') as number,
                          )) *
                          100,
                      ),
                    )}%`,
                  }}
                />
              </span>
            </div>
          )}
        </div>

        {/* Top-Right Reserved Exclusively for Game Menu Button */}
        <button
          type="button"
          onClick={() => {
            gameAudio.playCrispClick();
            if (gameState.status === 'PLAYING') {
              setIsGameMenuOpen((open) => !open);
            } else {
              setIsHowToPlayOpen(true);
            }
          }}
          aria-label="Game Menu"
          className="shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-800/90 hover:bg-slate-700 border border-amber-300/45 text-amber-100 text-xs font-bold transition-colors cursor-pointer">
          <Menu size={14} />
          <span>Menu</span>
        </button>
      </header>

      {/* FLUID FULL-VIEWPORT RESPONSIVE PLAYFIELD CANVAS CONTAINER */}
      {assetsReady && (
        <div
          ref={playfieldContainerRef}
          className="flex-1 w-full min-h-0 relative overflow-hidden bg-[#0b1020]">
          <canvas
            ref={canvasRef}
            onContextMenu={(e) => e.preventDefault()}
            className="w-full h-full block"
          />

          {/* Direct Screen-Touch Steering Surface (Left Half = CCW, Right Half = CW; Mouse Clicks = Pulse/Flip) */}
          <DirectTouchSurface
            touch={touchRef}
            active={
              gameState.status === 'PLAYING' &&
              !isGameMenuOpen &&
              !isHowToPlayOpen &&
              !isSectorBriefingOpen &&
              !isLeaderboardOpen
            }
            onMouseFire={handleMouseFire}
            onMouseFlip={handleMouseFlip}
          />

          {/* Post-Start Launch Gap READY / GO Badge (centered, pointer-events-none) */}
          {gameState.status === 'PLAYING' &&
            !isGameMenuOpen &&
            !isHowToPlayOpen &&
            !isSectorBriefingOpen &&
            !isLeaderboardOpen &&
            (hud.launchCountdown > 0 || goBannerVisible) && (
              <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center">
                <div className="px-5 py-2.5 rounded-xl bg-[#0f172a]/85 border border-amber-300/50 backdrop-blur-md shadow-2xl text-center">
                  <div
                    className="text-xs uppercase tracking-[0.22em] text-amber-300 font-bold"
                    style={{fontFamily: THEME.displayFont}}>
                    {hud.runMode === 'chromatic_infinite'
                      ? 'Infinite Chromatic Mode · LVL 1'
                      : hud.runMode === 'sector_infinite'
                        ? `Sector ${gameState.level} ∞ · ${currentSectorDef.name}`
                        : `Sector ${gameState.level} · ${currentSectorDef.name}`}
                  </div>
                  <div
                    className="text-2xl sm:text-3xl font-black text-white tracking-wider mt-0.5"
                    style={{fontFamily: THEME.displayFont}}>
                    {hud.launchCountdown > 0 ? 'READY' : 'GO!'}
                  </div>
                </div>
              </div>
            )}

          {/* Celebratory Infinite Level-Up Toast (non-blocking top-center, auto-dismisses) */}
          {gameState.status === 'PLAYING' &&
            !isGameMenuOpen &&
            !isHowToPlayOpen &&
            !isSectorBriefingOpen &&
            !isLeaderboardOpen &&
            levelUpToast && (
              <div className="pointer-events-none absolute top-3 inset-x-0 z-20 flex justify-center px-3">
                <div className="px-4 py-1.5 rounded-xl bg-[#0f172a]/90 border-2 border-purple-300/75 backdrop-blur-md shadow-[0_0_24px_rgba(168,85,247,0.45)] flex items-center gap-2 text-center">
                  <Sparkles size={16} className="text-amber-300 shrink-0" />
                  <div className="text-xs sm:text-sm font-black text-white tracking-wide">
                    <span className="text-purple-200">
                      LVL {levelUpToast.level}
                    </span>{' '}
                    <span className="text-slate-300 font-semibold">
                      · {levelUpToast.label}
                    </span>{' '}
                    <span className="text-amber-300">
                      +{levelUpToast.bonus}
                    </span>
                  </div>
                </div>
              </div>
            )}
        </div>
      )}

      {/* RIGHT-THUMB TOUCH ACTION BUTTONS (Pulse & Flip only; rotation uses direct screen touch) */}
      {showTouchControls &&
        gameState.status === 'PLAYING' &&
        !isGameMenuOpen &&
        !isHowToPlayOpen &&
        !isSectorBriefingOpen &&
        !isLeaderboardOpen && (
          <div className="absolute inset-0 z-30 pointer-events-none">
            <div
              className="absolute right-8 flex flex-wrap justify-end items-end gap-3 max-w-[calc(50%-40px)]"
              style={{bottom: 'calc(28px + env(safe-area-inset-bottom, 0px))'}}>
              <TapButton
                touch={touchRef}
                name="flip"
                className={`min-w-[48px] min-h-[48px] w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 flex flex-col items-center justify-center font-extrabold text-[11px] shadow-lg shrink-0 ${
                  hud.flipCooldownPct > 0
                    ? 'border-slate-400/50 bg-slate-800/75 text-slate-300'
                    : 'border-emerald-300 bg-emerald-600/75 text-white'
                }`}>
                <RotateCw size={16} />
                <span>FLIP</span>
              </TapButton>
              <TapButton
                touch={touchRef}
                name="pulse"
                className={`min-w-[48px] min-h-[48px] w-16 h-16 sm:w-20 sm:h-20 rounded-full border-2 flex flex-col items-center justify-center font-extrabold text-xs shadow-xl shrink-0 ${
                  hud.charges > 0
                    ? 'border-amber-200 bg-amber-500/80 text-slate-950'
                    : 'border-cyan-300/60 bg-slate-800/80 text-cyan-200'
                }`}>
                <Zap size={18} />
                <span>PULSE</span>
                <span className="text-[10px] leading-none opacity-90">
                  ({hud.charges})
                </span>
              </TapButton>
            </div>
          </div>
        )}

      {/* ==================== MANDATORY HOW TO PLAY & GAME RULES NOTIFICATION POP-UP ==================== */}
      {gameState.status === 'PLAYING' &&
        isSectorBriefingOpen &&
        !isGameMenuOpen &&
        !isHowToPlayOpen &&
        !isLeaderboardOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="How to Play and Game Rules"
            data-overlay-container=""
            data-playground-modal="true"
            className="fixed inset-0 z-[42] bg-[#040914]/80 backdrop-blur-[3px] flex items-center justify-center p-2 sm:p-4 touch-auto">
            <div className="w-full max-w-md max-h-[calc(100dvh-16px)] flex flex-col overflow-hidden bg-[#0c182c]/95 backdrop-blur-md border-2 border-cyan-400/70 rounded-2xl p-3.5 sm:p-4 [@media(max-height:450px)]:p-2.5 gap-2 [@media(max-height:450px)]:gap-1.5 shadow-[0_24px_64px_rgba(8,145,178,0.3)]">
              {/* Pinned Header: Mode Badge + Upcoming Section Title */}
              <div className="shrink-0 flex flex-col items-center text-center gap-1">
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  <span className="text-[10px] uppercase tracking-[0.2em] font-extrabold text-teal-300">
                    How to Play &amp; Game Rules
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[10px] font-black uppercase tracking-wider whitespace-nowrap ${
                      hud.runMode === 'chromatic_infinite'
                        ? 'bg-teal-500/25 border-teal-300/75 text-teal-100'
                        : hud.runMode === 'sector_infinite'
                          ? 'bg-indigo-500/25 border-indigo-300/75 text-indigo-100'
                          : 'bg-cyan-500/20 border-cyan-300/75 text-cyan-100'
                    }`}>
                    {hud.runMode === 'chromatic_infinite'
                      ? 'CHROMATIC ∞'
                      : hud.runMode === 'sector_infinite'
                        ? 'INFINITE ∞'
                        : `CAMPAIGN · ${gameState.level}/${TOTAL_SECTORS}`}
                  </span>
                </div>

                <h2
                  className="text-lg sm:text-xl [@media(max-height:450px)]:text-base font-black text-center leading-tight bg-gradient-to-r from-cyan-200 via-sky-100 to-teal-300 bg-clip-text text-transparent"
                  style={{fontFamily: THEME.displayFont}}>
                  {hud.runMode === 'chromatic_infinite'
                    ? 'INFINITE CHROMATIC MODE'
                    : `SECTOR ${String(gameState.level).padStart(2, '0')} — ${currentSectorDef.name.toUpperCase()}`}
                </h2>
              </div>

              {/* Scrollable How to Play & Section Rules Content (keeps OK always visible) */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-auto pr-0.5 space-y-2 [@media(max-height:450px)]:space-y-1.5 text-[11px] sm:text-xs text-sky-100">
                {/* Section-Specific Rule Highlight */}
                <div
                  className={`w-full px-2.5 py-2 [@media(max-height:450px)]:py-1.5 rounded-xl border leading-snug ${
                    hud.runMode === 'chromatic_infinite'
                      ? 'bg-teal-950/75 border-teal-400/60 text-teal-50'
                      : hud.runMode === 'sector_infinite'
                        ? 'bg-indigo-950/75 border-indigo-400/60 text-indigo-50'
                        : 'bg-cyan-950/70 border-cyan-400/55 text-cyan-50'
                  }`}>
                  <div className="font-extrabold uppercase tracking-wider text-[10px] mb-0.5 text-cyan-300">
                    {hud.runMode === 'chromatic_infinite'
                      ? 'Mode Rule · Strict Color-Match (LVL 1 → ∞)'
                      : hud.runMode === 'sector_infinite'
                        ? `Section Highlight · ${currentSectorDef.obstacleBadge} (LVL 1 → ∞)`
                        : `Section Highlight · ${currentSectorDef.obstacleBadge}`}
                  </div>
                  {hud.runMode === 'chromatic_infinite' ? (
                    <span>
                      Only <strong className="text-amber-300">Solar Amber</strong>{' '}
                      bolts shatter Solar Locks &amp; only{' '}
                      <strong className="text-emerald-300">Lunar Emerald</strong>{' '}
                      bolts shatter Lunar Locks across endless escalating levels
                      (LVL 1 → ∞). Mismatched bolts deflect!
                    </span>
                  ) : hud.runMode === 'sector_infinite' ? (
                    <span>
                      {currentSectorDef.briefingNote}{' '}
                      <strong className="text-indigo-200">
                        Infinite Rule:
                      </strong>{' '}
                      Every completed cycle advances your level (LVL 1 → ∞) with
                      faster speed &amp; bonus points.
                    </span>
                  ) : (
                    <span>
                      {currentSectorDef.briefingNote} Reach{' '}
                      <strong className="text-teal-300">100%</strong>{' '}
                      distance to clear Sector {gameState.level}.
                    </span>
                  )}
                </div>

                {/* How to Play Controls Summary */}
                <div className="px-2.5 py-2 [@media(max-height:450px)]:py-1.5 rounded-xl bg-[#10223b]/90 border border-cyan-400/35 space-y-1">
                  <div className="font-extrabold text-teal-300 text-[10px] uppercase tracking-wider">
                    How to Play
                  </div>
                  <ul className="space-y-0.5 leading-snug">
                    <li>
                      <strong className="text-white">Rotate Twin Cores:</strong>{' '}
                      Touch &amp; hold Left / Right side of screen, or press{' '}
                      <strong className="text-cyan-200">A / D</strong> / Arrow
                      Keys.
                    </li>
                    <li>
                      <strong className="text-white">Fire Bolts:</strong> Tap{' '}
                      <strong className="text-sky-300">Pulse</strong> /{' '}
                      <strong className="text-cyan-200">Space / W / ↑</strong> /
                      Left Click to shoot upward Harmonic Bolts.
                    </li>
                    <li>
                      <strong className="text-white">Swap 180°:</strong> Tap{' '}
                      <strong className="text-teal-300">Flip</strong> /{' '}
                      <strong className="text-teal-200">Shift / S / ↓</strong> /
                      Right Click to invert Solar &amp; Lunar cores.
                    </li>
                  </ul>
                </div>

                {/* Core Section Rules */}
                <div className="px-2.5 py-2 [@media(max-height:450px)]:py-1.5 rounded-xl bg-[#10223b]/90 border border-cyan-400/35 space-y-1">
                  <div className="font-extrabold text-sky-300 text-[10px] uppercase tracking-wider">
                    Section Rules
                  </div>
                  <ul className="space-y-0.5 leading-snug">
                    <li>
                      <strong className="text-rose-400">
                        Obsidian Monoliths:
                      </strong>{' '}
                      Dark-crimson barriers cannot be broken — dodge around
                      them!
                    </li>
                    <li>
                      <strong className="text-purple-300">
                        Prism Gates &amp; Locks:
                      </strong>{' '}
                      {hud.runMode === 'chromatic_infinite'
                        ? 'Shatter Solar Amber & Lunar Emerald Locks using matching-color bolts only.'
                        : gameState.level === 1
                          ? 'Shatter amethyst Violet Prism Gates with either core bolt.'
                          : 'Shatter Violet Gates with any bolt, or match Solar Amber / Lunar Emerald Prism Locks.'}
                    </li>
                    <li>
                      <strong className="text-cyan-300">Charge Nodes:</strong>{' '}
                      Shatter or touch Octahedron Charge Nodes for{' '}
                      <strong className="text-white">+3 Pulse Charges</strong>.
                    </li>
                    <li>
                      <strong className="text-amber-200">
                        Aegis Invincibility Relics:
                      </strong>{' '}
                      Touch pearl-gold hexagonal relics with either core for{' '}
                      <strong className="text-amber-200">
                        10s invincibility
                      </strong>
                      !
                    </li>
                  </ul>
                </div>
              </div>

              {/* Pinned Prominent OK Button (always visible & clickable; Enter/Space supported) */}
              <button
                ref={briefingBtnRef}
                type="button"
                autoFocus
                data-testid="begin-sector-button"
                onClick={dismissSectorBriefing}
                className="shrink-0 w-full min-h-[48px] px-4 py-2.5 [@media(max-height:450px)]:py-2 rounded-xl bg-gradient-to-r from-cyan-400 via-sky-300 to-teal-300 hover:brightness-110 text-slate-950 font-black text-base tracking-widest uppercase shadow-[0_0_24px_rgba(34,211,238,0.45)] transition-all flex items-center justify-center gap-2 cursor-pointer">
                <span>OK</span>
              </button>
            </div>
          </div>
        )}

      {/* ==================== START / TITLE SCREEN ==================== */}
      {gameState.status === 'START' &&
        !autoStartPending &&
        assetsReady &&
        !isSectorSelectOpen &&
        !isHowToPlayOpen &&
        !isLeaderboardOpen && (
          <MenuOverlay tone="neutral" zIndex={40}>
            <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#121a30] border-2 border-amber-300/50 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-[0_20px_60px_rgba(0,0,0,0.85)]">
              <div className="flex items-center gap-2 [@media(max-height:450px)]:hidden">
                <span className="w-3 h-3 rounded-full bg-amber-400 shadow-[0_0_10px_#f59e0b]" />
                <span className="text-[11px] uppercase tracking-[0.26em] text-amber-200/85 font-bold">
                  Astral Observatory
                </span>
                <span className="w-3 h-3 rounded-full bg-emerald-400 shadow-[0_0_10px_#10b981]" />
              </div>

              <h1
                className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl font-black text-center leading-tight bg-gradient-to-r from-amber-200 via-amber-400 to-emerald-300 bg-clip-text text-transparent"
                style={{fontFamily: THEME.displayFont}}>
                PRISM ORBIT
              </h1>

              <p className="text-slate-200/90 text-center text-xs sm:text-sm line-clamp-2 max-w-xs">
                Rotate twin Solar &amp; Lunar cores to dodge descending Obsidian
                Monoliths and fire Harmonic Bolts upward to shatter Prism Gates.
              </p>

              {/* Two Prominent Playable Modes: Campaign (Sectors 1-25) AND Infinite Section (All 25 Levels Unlocked) */}
              <div className="w-full grid grid-cols-1 [@media(max-height:450px)]:grid-cols-2 gap-2 [@media(max-height:450px)]:gap-1.5">
                <button
                  ref={startBtnRef}
                  type="button"
                  onClick={() => {
                    runModeRef.current = 'campaign';
                    initGame();
                  }}
                  autoFocus
                  data-testid="start-button"
                  className="w-full min-h-[48px] px-4 py-2.5 [@media(max-height:450px)]:py-2 rounded-xl bg-gradient-to-r from-amber-400 via-amber-300 to-emerald-300 hover:brightness-110 text-slate-950 font-black text-sm sm:text-base [@media(max-height:450px)]:text-xs tracking-wide shadow-[0_0_24px_rgba(245,158,11,0.4)] transition-all flex items-center justify-center gap-2 cursor-pointer">
                  <Play size={18} className="shrink-0" />
                  <span>CAMPAIGN (SECTORS 1–25)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setSectorSelectTab('infinite');
                    setIsSectorSelectOpen(true);
                  }}
                  data-testid="infinite-mode-button"
                  className="w-full min-h-[48px] px-4 py-2.5 [@media(max-height:450px)]:py-2 rounded-xl bg-gradient-to-r from-purple-400 via-cyan-300 to-emerald-300 hover:brightness-110 text-slate-950 font-black text-sm sm:text-base [@media(max-height:450px)]:text-xs tracking-wide shadow-[0_0_20px_rgba(168,85,247,0.38)] transition-all flex items-center justify-center gap-2 cursor-pointer">
                  <Sparkles size={18} className="shrink-0" />
                  <span>INFINITE (ALL 25 OPEN)</span>
                </button>
              </div>

              {/* Secondary Buttons: Sectors & Sector Infinite, Leaderboard, How to Play */}
              <div className="w-full grid grid-cols-2 [@media(max-height:450px)]:grid-cols-3 gap-2 [@media(max-height:450px)]:gap-1.5">
                <button
                  type="button"
                  data-testid="sector-select-button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setSectorSelectTab('campaign');
                    setIsSectorSelectOpen(true);
                  }}
                  className="min-h-[48px] px-2.5 py-2 rounded-xl bg-purple-950/75 hover:bg-purple-900/80 border border-purple-400/50 text-purple-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer">
                  <Star size={15} className="text-amber-300 shrink-0" />
                  <span className="truncate">Sectors &amp; ∞</span>
                </button>

                <button
                  type="button"
                  data-testid="leaderboard-button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setIsLeaderboardOpen(true);
                  }}
                  className="min-h-[48px] px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-amber-300/45 text-amber-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer">
                  <Trophy size={15} className="text-amber-300 shrink-0" />
                  <span className="truncate">Leaderboard</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setIsHowToPlayOpen(true);
                  }}
                  className="col-span-2 [@media(max-height:450px)]:col-span-1 min-h-[48px] px-2.5 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer">
                  <HelpCircle size={15} className="text-cyan-300 shrink-0" />
                  <span className="truncate">How to Play</span>
                </button>
              </div>

              {/* Compact Personal Best Stats Bar (hidden on ultra-short landscape phones) */}
              {(saveData.bestCampaignScore > 0 ||
                saveData.bestEndlessScore > 0 ||
                gameHistory.length > 0) && (
                <div className="w-full flex flex-wrap items-center justify-around gap-x-2 gap-y-1 pt-1.5 border-t border-slate-700/80 text-[11px] text-slate-300 [@media(max-height:450px)]:hidden">
                  <span>
                    Campaign:{' '}
                    <strong className="text-amber-300">
                      {saveData.bestCampaignScore.toLocaleString()}
                    </strong>
                  </span>
                  <span>
                    Chromatic ∞:{' '}
                    <strong className="text-emerald-300">
                      {saveData.bestEndlessScore.toLocaleString()}
                    </strong>
                  </span>
                  <span>
                    Runs:{' '}
                    <strong className="text-purple-200">
                      {gameHistory.length}
                    </strong>
                  </span>
                </div>
              )}
            </div>
          </MenuOverlay>
        )}

      {/* ==================== RESPONSIVE 25-SECTOR SELECT & INFINITE SECTION MODAL ==================== */}
      {isSectorSelectOpen && !isLeaderboardOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Sector Select and Infinite Section"
          data-overlay-container=""
          data-playground-modal="true"
          className="fixed inset-0 z-[45] bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4 touch-auto">
          <div className="w-full max-w-4xl max-h-[calc(100dvh-16px)] flex flex-col overflow-hidden bg-[#121a30]/95 backdrop-blur-md border-2 border-amber-300/55 rounded-2xl p-3 sm:p-4 [@media(max-height:450px)]:p-2.5 gap-2.5 [@media(max-height:450px)]:gap-1.5 shadow-[0_24px_68px_rgba(0,0,0,0.92)]">
            {/* Pinned Header */}
            <div className="shrink-0 text-center">
              <h2
                className="text-lg sm:text-2xl [@media(max-height:450px)]:text-base font-black text-amber-200 leading-tight"
                style={{fontFamily: THEME.displayFont}}>
                {sectorSelectTab === 'infinite'
                  ? 'INFINITE SECTION · 25 SECTORS'
                  : 'OBSERVATORY SECTORS (01–25)'}
              </h2>
              <p className="text-[11px] text-slate-300 mt-0.5 [@media(max-height:450px)]:hidden">
                {sectorSelectTab === 'infinite' ? (
                  <>
                    All <strong className="text-emerald-300">25 Sectors</strong>{' '}
                    &amp; Infinite Chromatic Mode are{' '}
                    <strong className="text-emerald-300">100% Unlocked</strong>{' '}
                    from the start!
                  </>
                ) : (
                  <>
                    Progress through Sectors 01–25 in Campaign (Unlocked:{' '}
                    <strong className="text-amber-300">
                      {saveData.unlockedSector}/{TOTAL_SECTORS}
                    </strong>
                    ), or launch any Sector in{' '}
                    <strong className="text-purple-200">
                      unlocked Infinite (∞)
                    </strong>{' '}
                    anytime!
                  </>
                )}
              </p>
            </div>

            {/* Pinned Mode Tabs: Infinite (All 25 Unlocked) vs Campaign (1-25) */}
            <div className="shrink-0 w-full grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="tab-infinite-section"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setSectorSelectTab('infinite');
                }}
                className={`min-h-[48px] px-2.5 py-2 rounded-xl border text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  sectorSelectTab === 'infinite'
                    ? 'bg-gradient-to-r from-purple-400 via-fuchsia-300 to-cyan-300 border-purple-200 text-slate-950 shadow-[0_0_16px_rgba(168,85,247,0.38)]'
                    : 'bg-slate-800/90 hover:bg-slate-700 border-purple-400/45 text-purple-100'
                }`}>
                <Sparkles size={15} className="shrink-0" />
                <span className="truncate">Infinite ∞ (All 25 Open)</span>
              </button>

              <button
                type="button"
                data-testid="tab-campaign-section"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setSectorSelectTab('campaign');
                }}
                className={`min-h-[48px] px-2.5 py-2 rounded-xl border text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  sectorSelectTab === 'campaign'
                    ? 'bg-gradient-to-r from-amber-400 via-amber-300 to-emerald-300 border-amber-200 text-slate-950 shadow-[0_0_16px_rgba(245,158,11,0.35)]'
                    : 'bg-slate-800/90 hover:bg-slate-700 border-amber-300/40 text-amber-100'
                }`}>
                <Star size={15} className="shrink-0" />
                <span className="truncate">Campaign (01–25)</span>
              </button>
            </div>

            {/* Smooth Scrollable 25-Sector Responsive Grid */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-auto pr-0.5 space-y-2.5">
              {sectorSelectTab === 'infinite' ? (
                <>
                  {/* Featured Infinite Chromatic Mode Card — Always 100% Unlocked */}
                  <div className="w-full p-2.5 sm:p-3 [@media(max-height:450px)]:p-2 rounded-xl bg-gradient-to-r from-emerald-950/85 via-slate-900/95 to-cyan-950/85 border border-emerald-400/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-[0_0_18px_rgba(16,185,129,0.18)]">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs sm:text-sm font-black text-emerald-200">
                          Infinite Chromatic Mode
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-emerald-400/20 border border-emerald-300/60 text-[9px] font-black uppercase tracking-wider text-emerald-200">
                          Unlocked
                        </span>
                      </div>
                      <div className="text-[10px] sm:text-xs text-slate-200/90 mt-0.5">
                        Endless color-match-only Solar &amp; Lunar Prism Locks ·{' '}
                        <strong className="text-cyan-200">
                          {saveData.bestEndlessScore > 0
                            ? `Best LVL ${Math.max(1, saveData.bestChromaticLevel)} · ${saveData.bestEndlessScore.toLocaleString()}`
                            : 'LVL 1 → ∞ Ready'}
                        </strong>
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="launch-chromatic-infinite-button"
                      onClick={startEndlessRun}
                      className="shrink-0 min-h-[48px] px-3.5 py-2 rounded-lg bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-300 hover:brightness-110 text-slate-950 text-xs font-black flex items-center justify-center gap-1.5 shadow-[0_0_14px_rgba(16,185,129,0.35)] cursor-pointer">
                      <Activity size={14} className="shrink-0" />
                      <span>Play Chromatic ∞</span>
                    </button>
                  </div>

                  {/* All 25 Sector Infinite Cards (01-25) — ALWAYS 100% Unlocked, Zero Lock Icons/Disabled States */}
                  <div className="w-full grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                    {SECTORS.map((sec) => {
                      const numLabel = String(sec.id).padStart(2, '0');
                      const infBestScore =
                        saveData.sectorInfiniteBestScores[sec.id] ?? 0;
                      const infBestLvl =
                        saveData.sectorInfiniteBestLevels[sec.id] ?? 0;

                      return (
                        <div
                          key={sec.id}
                          className="p-2 sm:p-2.5 rounded-xl bg-slate-900/95 border border-purple-400/45 flex flex-col justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="px-1.5 py-0.5 rounded-md bg-purple-500/25 border border-purple-300/55 text-[10px] font-black text-purple-200 whitespace-nowrap">
                                {numLabel}
                              </span>
                              <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/50 text-[9px] font-black uppercase text-emerald-200 whitespace-nowrap">
                                Open
                              </span>
                            </div>
                            <div className="text-xs font-extrabold text-slate-100 leading-snug line-clamp-1">
                              {sec.name}
                            </div>
                            <div className="text-[10px] text-cyan-200/90 font-semibold truncate">
                              {sec.obstacleBadge}
                            </div>
                            <div className="text-[10px] text-slate-300 truncate">
                              {infBestLvl > 0 ? (
                                <strong className="text-purple-200">
                                  LVL {infBestLvl} ·{' '}
                                  {infBestScore.toLocaleString()}
                                </strong>
                              ) : (
                                <span className="text-slate-400">
                                  LVL 1 → ∞ Ready
                                </span>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            data-testid={`sector-${sec.id}-infinite-button`}
                            onClick={() => startSectorInfiniteRun(sec.id)}
                            className="w-full min-h-[48px] px-2 py-1.5 rounded-lg bg-gradient-to-r from-purple-400 via-fuchsia-300 to-cyan-300 hover:brightness-110 text-slate-950 text-xs font-black flex items-center justify-center gap-1 shadow-[0_0_12px_rgba(168,85,247,0.3)] cursor-pointer">
                            <Sparkles size={13} className="shrink-0" />
                            <span>Play ∞</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {SECTORS.map((sec) => {
                    const numLabel = String(sec.id).padStart(2, '0');
                    const campaignUnlocked = sec.id <= saveData.unlockedSector;
                    const campBest = saveData.sectorBestScores[sec.id] ?? 0;
                    const infBestScore =
                      saveData.sectorInfiniteBestScores[sec.id] ?? 0;
                    const infBestLvl =
                      saveData.sectorInfiniteBestLevels[sec.id] ?? 0;

                    return (
                      <div
                        key={sec.id}
                        className="p-2.5 rounded-xl bg-slate-900/95 border border-amber-300/35 flex flex-col justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="px-1.5 py-0.5 rounded-md bg-amber-400/20 border border-amber-300/55 text-[10px] font-black text-amber-200 shrink-0">
                                {numLabel}
                              </span>
                              <span className="text-xs sm:text-sm font-extrabold text-slate-100 truncate">
                                {sec.name}
                              </span>
                            </div>
                          </div>

                          <div className="text-[10px] text-cyan-200 font-semibold truncate">
                            {sec.obstacleBadge}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10px] text-slate-300">
                            <span>
                              Camp:{' '}
                              <strong className="text-amber-300">
                                {campBest > 0 ? campBest.toLocaleString() : '—'}
                              </strong>
                            </span>
                            <span>
                              ∞:{' '}
                              <strong className="text-purple-200">
                                {infBestLvl > 0
                                  ? `L${infBestLvl} · ${infBestScore.toLocaleString()}`
                                  : 'Open'}
                              </strong>
                            </span>
                          </div>
                        </div>

                        <div className="w-full grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            disabled={!campaignUnlocked}
                            data-testid={`sector-${sec.id}-campaign-button`}
                            onClick={() => {
                              gameAudio.playCrispClick();
                              startRun(sec.id, 0, 'campaign');
                            }}
                            className={`min-h-[48px] px-2 py-1.5 rounded-lg border text-xs font-extrabold flex items-center justify-center gap-1 transition-colors ${
                              campaignUnlocked
                                ? 'bg-slate-800 hover:bg-slate-700 border-amber-300/50 text-amber-100 cursor-pointer'
                                : 'bg-slate-950/75 border-slate-800 text-slate-400 cursor-not-allowed'
                            }`}>
                            <Play size={13} className="shrink-0" />
                            <span>
                              {campaignUnlocked ? 'Campaign' : 'Locked'}
                            </span>
                          </button>

                          <button
                            type="button"
                            data-testid={`sector-${sec.id}-infinite-button`}
                            onClick={() => startSectorInfiniteRun(sec.id)}
                            className="min-h-[48px] px-2 py-1.5 rounded-lg bg-gradient-to-r from-purple-400 via-fuchsia-300 to-cyan-300 hover:brightness-110 text-slate-950 text-xs font-black flex items-center justify-center gap-1 shadow-[0_0_12px_rgba(168,85,247,0.3)] cursor-pointer">
                            <Sparkles size={13} className="shrink-0" />
                            <span>Play ∞</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Pinned Back Action */}
            <button
              type="button"
              onClick={() => {
                gameAudio.playCrispClick();
                setIsSectorSelectOpen(false);
              }}
              className="shrink-0 w-full min-h-[48px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-500 text-white font-bold text-sm cursor-pointer">
              Back
            </button>
          </div>
        </div>
      )}

      {/* ==================== PAUSE / GAME MENU OVERLAY ==================== */}
      {isGameMenuOpen && gameState.status === 'PLAYING' && !isLeaderboardOpen && (
        <MenuOverlay tone="neutral" zIndex={40}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#121a30] border-2 border-amber-300/50 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <h2
              className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl font-black text-amber-200 leading-tight"
              style={{fontFamily: THEME.displayFont}}>
              GAME MENU
            </h2>

            {/* ONLY Resume is full-width (Row 1) */}
            <button
              ref={resumeBtnRef}
              type="button"
              autoFocus
              onClick={() => {
                gameAudio.playCrispClick();
                setIsGameMenuOpen(false);
              }}
              className="w-full min-h-[48px] px-4 py-2.5 [@media(max-height:450px)]:py-2 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-300 hover:brightness-110 text-slate-950 font-black text-base sm:text-lg [@media(max-height:450px)]:text-sm flex items-center justify-center gap-2 cursor-pointer">
              <Play size={18} />
              <span>Resume</span>
            </button>

            {/* ALL Secondary Controls in Compact Grid (<= 4 total rows on short landscape) */}
            <div className="w-full grid grid-cols-2 [@media(max-height:450px)]:grid-cols-3 gap-2 [@media(max-height:450px)]:gap-1.5">
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  const sim = simRef.current;
                  const curScore = gameStateRef.current.score;
                  const curLevel = gameStateRef.current.level;
                  if (
                    !isSectorBriefingOpenRef.current &&
                    (sim.distanceTraveled >= 60 ||
                      sim.shattersThisRun > 0 ||
                      curScore > levelStartScoreRef.current)
                  ) {
                    updateSavedRecords(
                      curScore,
                      null,
                      sim.runMode,
                      sim.bestRunStreak,
                      Math.floor(sim.distanceTraveled / 20),
                      sim.infiniteLevel,
                      curLevel,
                    );
                    recordRunHistory('ENDED', curScore, sim, curLevel);
                  }
                  setIsGameMenuOpen(false);
                  startRun(
                    curLevel,
                    runModeRef.current === 'campaign'
                      ? levelStartScoreRef.current
                      : 0,
                    runModeRef.current,
                  );
                }}
                className="min-h-[48px] px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-amber-300/35 text-amber-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer">
                <RotateCw size={15} className="shrink-0" />
                <span className="truncate">Try Level Again</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsLeaderboardOpen(true);
                }}
                className="min-h-[48px] px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-amber-300/45 text-amber-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer">
                <Trophy size={15} className="text-amber-300 shrink-0" />
                <span className="truncate">Leaderboard</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsHowToPlayOpen(true);
                }}
                className="min-h-[48px] px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-cyan-300/35 text-cyan-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer">
                <HelpCircle size={15} className="shrink-0" />
                <span className="truncate">How to Play</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const nextMuted = gameAudio.toggleMute();
                  setSfxMuted(nextMuted);
                  if (!nextMuted) gameAudio.playCrispClick();
                }}
                className="min-h-[48px] px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer">
                {sfxMuted ? (
                  <VolumeX size={15} className="text-rose-400 shrink-0" />
                ) : (
                  <Volume2 size={15} className="text-emerald-300 shrink-0" />
                )}
                <span>SFX: {sfxMuted ? 'Off' : 'On'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setMusicMuted((m) => !m);
                }}
                className="min-h-[48px] px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer">
                {musicMuted ? (
                  <VolumeX size={15} className="text-rose-400 shrink-0" />
                ) : (
                  <Volume2 size={15} className="text-amber-300 shrink-0" />
                )}
                <span>Music: {musicMuted ? 'Off' : 'On'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setAssistOn((a) => !a);
                }}
                className={`min-h-[48px] px-2.5 py-2 rounded-xl border font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer ${
                  assistOn
                    ? 'bg-emerald-900/75 border-emerald-400/60 text-emerald-100'
                    : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-100'
                }`}>
                <Shield size={15} className="shrink-0" />
                <span>Assist: {assistOn ? 'On' : 'Off'}</span>
              </button>

              <button
                type="button"
                onClick={quitToMainMenu}
                className="col-span-2 [@media(max-height:450px)]:col-span-3 min-h-[48px] px-3 py-2 rounded-xl bg-rose-950/80 hover:bg-rose-900 border border-rose-400/50 text-rose-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer">
                <Home size={15} className="shrink-0" />
                <span>Quit to Menu</span>
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* ==================== HOW TO PLAY & ACCESSIBILITY OVERLAY (zIndex 50, dims menu behind) ==================== */}
      {isHowToPlayOpen && (
        <MenuOverlay tone="neutral" zIndex={50}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#0f172a] border-2 border-cyan-300/55 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-2.5 [@media(max-height:450px)]:gap-1.5 shadow-[0_24px_64px_rgba(0,0,0,0.95)]">
            <h2
              className="text-2xl sm:text-3xl [@media(max-height:450px)]:text-xl font-black text-cyan-200 leading-tight"
              style={{fontFamily: THEME.displayFont}}>
              HOW TO PLAY
            </h2>

            <div className="w-full space-y-2 text-xs sm:text-sm text-slate-200">
              <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-700/80">
                <div className="font-bold text-amber-300 mb-1">Controls</div>
                <ul className="space-y-1 text-[11px] sm:text-xs text-slate-200">
                  <li>
                    <strong className="text-white">Rotate Ring:</strong> Touch
                    &amp; hold Left / Right side of screen, or press A / D &amp;
                    Left / Right Arrow Keys
                  </li>
                  <li>
                    <strong className="text-white">Fire Upward Pulse:</strong>{' '}
                    Tap PULSE, Left Click, or press Space / Enter / W / ↑ / J
                  </li>
                  <li>
                    <strong className="text-white">Phase Flip (180°):</strong>{' '}
                    Tap FLIP, Right Click, or press Shift / S / ↓ / K (Pause: P
                    / Esc)
                  </li>
                </ul>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-700/80">
                <div className="font-bold text-emerald-300 mb-1">
                  Observatory Archetypes
                </div>
                <ul className="space-y-1 text-[11px] sm:text-xs text-slate-200">
                  <li>
                    <span className="text-rose-400 font-bold">
                      Obsidian Monolith:
                    </span>{' '}
                    Indestructible descending barrier — rotate both cores around
                    it.
                  </li>
                  <li>
                    <span className="text-purple-300 font-bold">
                      Violet Prism Gate:
                    </span>{' '}
                    Shatters from any Harmonic Bolt.
                  </li>
                  <li>
                    <span className="text-amber-300 font-bold">
                      Solar Lock (Starburst)
                    </span>{' '}
                    &amp;{' '}
                    <span className="text-emerald-300 font-bold">
                      Lunar Lock (Rings):
                    </span>{' '}
                    Shatter only with matching core bolts!
                  </li>
                  <li>
                    <span className="text-cyan-300 font-bold">
                      Octahedron Charge Node:
                    </span>{' '}
                    Shatter or collect for +3 Pulse Charges &amp; Streak boost.
                  </li>
                  <li>
                    <span className="text-amber-200 font-bold">
                      Aegis Invincibility Relic:
                    </span>{' '}
                    Touch directly with either core for 10s of full
                    invincibility!
                  </li>
                </ul>
              </div>
            </div>

            <div className="w-full grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={toggleReducedShake}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold text-xs sm:text-sm cursor-pointer">
                Shake: {saveData.reducedShake ? 'Reduced' : 'Normal'}
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsHowToPlayOpen(false);
                }}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-300 hover:brightness-110 text-slate-950 font-black text-xs sm:text-sm cursor-pointer">
                Close
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* ==================== SECTOR CLEAR TRANSITION ==================== */}
      {gameState.status === 'LEVEL_COMPLETE' && !isLeaderboardOpen && (
        <MenuOverlay tone="victory" zIndex={40}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#121a30] border-2 border-emerald-400/60 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <div className="text-xs uppercase tracking-[0.22em] text-emerald-300 font-bold">
              Sector {gameState.level} Cleared
            </div>
            <h2
              className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl font-black text-amber-200 text-center leading-tight"
              style={{fontFamily: THEME.displayFont}}>
              {currentSectorDef.name}
            </h2>
            <p className="text-slate-200 text-sm text-center">
              Score:{' '}
              <strong className="text-amber-300">
                {gameState.score.toLocaleString()}
              </strong>{' '}
              · Shatters:{' '}
              <strong className="text-cyan-300">{hud.shattersThisRun}</strong>
            </p>

            <div className="w-full grid grid-cols-2 [@media(max-height:450px)]:grid-cols-3 gap-2">
              <button
                ref={retryBtnRef}
                type="button"
                autoFocus
                onClick={advanceToNextSector}
                data-testid="start-button"
                className="col-span-2 [@media(max-height:450px)]:col-span-1 min-h-[48px] px-3 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-amber-300 hover:brightness-110 text-slate-950 font-black text-sm sm:text-base flex items-center justify-center gap-1.5 cursor-pointer">
                <Play size={17} className="shrink-0" />
                <span>NEXT SECTOR</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsLeaderboardOpen(true);
                }}
                className="min-h-[48px] px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-amber-300/45 text-amber-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer">
                <Trophy size={15} className="text-amber-300 shrink-0" />
                <span>Leaderboard</span>
              </button>
              <button
                type="button"
                onClick={quitToMainMenu}
                className="min-h-[48px] px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer">
                <Home size={15} className="shrink-0" />
                <span>Main Menu</span>
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* ==================== GAME OVER OVERLAY ==================== */}
      {gameState.status === 'GAME_OVER' && !isLeaderboardOpen && (
        <MenuOverlay tone="danger" zIndex={40}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#181224] border-2 border-rose-500/60 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <h2
              className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl font-black text-rose-400 text-center leading-tight"
              style={{fontFamily: THEME.displayFont}}>
              AEGIS SHATTERED
            </h2>
            <p className="text-slate-200 text-sm text-center">
              {hud.runMode === 'chromatic_infinite'
                ? `Infinite Chromatic · LVL ${hud.infiniteLevel} · ${hud.distanceMeters}m`
                : hud.runMode === 'sector_infinite'
                  ? `Sector ${gameState.level} ∞ · LVL ${hud.infiniteLevel} · ${hud.distanceMeters}m`
                  : `Sector ${gameState.level} · ${hud.progressPct}% Reached`}{' '}
              · Score:{' '}
              <strong className="text-amber-300">
                {gameState.score.toLocaleString()}
              </strong>
              {hud.runMode === 'chromatic_infinite' && (
                <>
                  <br />
                  <span className="text-xs text-emerald-300">
                    Best Chromatic ∞:{' '}
                    <strong>
                      {saveData.bestEndlessScore.toLocaleString()}
                    </strong>{' '}
                    (LVL {Math.max(1, saveData.bestChromaticLevel)} ·{' '}
                    {saveData.bestEndlessDistance}m)
                  </span>
                </>
              )}
              {hud.runMode === 'sector_infinite' && (
                <>
                  <br />
                  <span className="text-xs text-purple-200">
                    Best Sector {gameState.level} ∞:{' '}
                    <strong>
                      {(
                        saveData.sectorInfiniteBestScores[gameState.level] ?? 0
                      ).toLocaleString()}
                    </strong>{' '}
                    (LVL{' '}
                    {Math.max(
                      1,
                      saveData.sectorInfiniteBestLevels[gameState.level] ?? 1,
                    )}
                    )
                  </span>
                </>
              )}
            </p>

            <div className="w-full grid grid-cols-2 [@media(max-height:450px)]:grid-cols-3 gap-2">
              <button
                ref={retryBtnRef}
                type="button"
                autoFocus
                onClick={initGame}
                data-testid="start-button"
                className="col-span-2 [@media(max-height:450px)]:col-span-1 min-h-[48px] px-3 py-2.5 rounded-xl bg-gradient-to-r from-rose-500 to-amber-400 hover:brightness-110 text-slate-950 font-black text-sm sm:text-base flex items-center justify-center gap-1.5 cursor-pointer">
                <RotateCw size={17} className="shrink-0" />
                <span>TRY AGAIN</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsLeaderboardOpen(true);
                }}
                className="min-h-[48px] px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-amber-300/45 text-amber-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer">
                <Trophy size={15} className="text-amber-300 shrink-0" />
                <span>Leaderboard</span>
              </button>
              <button
                type="button"
                onClick={quitToMainMenu}
                className="min-h-[48px] px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer">
                <Home size={15} className="shrink-0" />
                <span>Main Menu</span>
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* ==================== VICTORY OVERLAY ==================== */}
      {gameState.status === 'VICTORY' && !isLeaderboardOpen && (
        <MenuOverlay tone="victory" zIndex={40}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#121a30] border-2 border-amber-300/75 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <Trophy
              size={34}
              className="text-amber-300 [@media(max-height:450px)]:hidden"
            />
            <h2
              className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl font-black text-center leading-tight bg-gradient-to-r from-amber-200 via-amber-400 to-emerald-300 bg-clip-text text-transparent"
              style={{fontFamily: THEME.displayFont}}>
              OBSERVATORY MASTERED
            </h2>
            <p className="text-slate-200 text-sm text-center">
              All {TOTAL_SECTORS} Sectors Cleared · Final Score:{' '}
              <strong className="text-amber-300">
                {gameState.score.toLocaleString()}
              </strong>
              <br />
              <span className="text-emerald-300 text-xs font-bold">
                Test your mastery in Infinite Chromatic or Sector ∞!
              </span>
            </p>

            <div className="w-full grid grid-cols-2 gap-2">
              <button
                ref={retryBtnRef}
                type="button"
                autoFocus
                onClick={startEndlessRun}
                data-testid="start-button"
                className="min-h-[48px] px-3 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-300 hover:brightness-110 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer">
                <Activity size={16} className="shrink-0" />
                <span>CHROMATIC ∞</span>
              </button>
              <button
                type="button"
                onClick={resetGame}
                className="min-h-[48px] px-3 py-2.5 rounded-xl bg-amber-400/90 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer">
                <RotateCw size={16} className="shrink-0" />
                <span>PLAY AGAIN</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsLeaderboardOpen(true);
                }}
                className="min-h-[48px] px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-amber-300/45 text-amber-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer">
                <Trophy size={15} className="text-amber-300 shrink-0" />
                <span>Leaderboard</span>
              </button>
              <button
                type="button"
                onClick={quitToMainMenu}
                className="min-h-[48px] px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer">
                <Home size={15} className="shrink-0" />
                <span>Main Menu</span>
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* ==================== PERSISTENT LEADERBOARD & ALL-GAMES HISTORY MODAL ==================== */}
      {isLeaderboardOpen && (
        <LeaderboardModal
          history={gameHistory}
          saveData={saveData}
          onClose={() => setIsLeaderboardOpen(false)}
        />
      )}
    </div>
  );
}

// --- PROCEDURAL GLASSMORPHISM HELPER DRAWING FUNCTIONS ---

function drawRibbonTrail(
  ctx: CanvasRenderingContext2D,
  trail: TrailPoint[],
  color: string,
  scale = 1,
) {
  if (trail.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 1; i < trail.length; i++) {
    const p0 = trail[i - 1];
    const p1 = trail[i];
    const ratio = Math.max(0, 1 - p1.age / 0.26);
    ctx.strokeStyle = color;
    ctx.globalAlpha = ratio * 0.45;
    ctx.lineWidth = Math.max(1, ratio * 9.5 * scale);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawStarburstSigil(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? r : r * 0.36;
    const px = cx + Math.cos(a) * rad;
    const py = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawConcentricSigil(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(0, r), 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(0, r * 0.52), 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
