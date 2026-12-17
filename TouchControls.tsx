import React, {useEffect, useRef, useState} from 'react';

export interface TouchState {
  stickX: number; // raw -1..1 (shaped inside loop)
  stickY: number;
  stickActive: boolean;
  directSteer: number; // -1 (CCW left) .. +1 (CW right) from direct screen touch
  directTouchActive: boolean;
  held: Record<string, boolean>;
  taps: Record<string, number>;
  usingTouch: boolean;
}

const isCoarsePointer = (): boolean =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(pointer: coarse)').matches ?? false);

export const createTouchState = (usingTouch = isCoarsePointer()): TouchState => ({
  stickX: 0,
  stickY: 0,
  stickActive: false,
  directSteer: 0,
  directTouchActive: false,
  held: {},
  taps: {},
  usingTouch,
});

export function shapeAxis(raw: number, deadZone = 0.14, expo = 1.55): number {
  const a = Math.abs(raw);
  if (a <= deadZone) return 0;
  return (
    Math.sign(raw) *
    Math.pow(Math.min(1, (a - deadZone) / Math.max(0.01, 1 - deadZone)), expo)
  );
}

export function approach(
  current: number,
  target: number,
  rate: number,
  dt: number,
): number {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

export function useTouchMode(
  touch: React.MutableRefObject<TouchState>,
): boolean {
  const [showTouchControls, setShowTouchControls] = useState(isCoarsePointer);

  useEffect(() => {
    touch.current.usingTouch = isCoarsePointer();
    let deferredTouch: boolean | null = null;
    let flushTimer = 0;

    const clearDeferred = () => {
      deferredTouch = null;
      if (flushTimer) {
        window.clearTimeout(flushTimer);
        flushTimer = 0;
      }
    };

    const clearActiveTouches = () => {
      Object.assign(touch.current, {
        stickX: 0,
        stickY: 0,
        stickActive: false,
        directSteer: 0,
        directTouchActive: false,
        held: {},
        taps: {},
      });
    };

    const onPointerDown = (e: PointerEvent) => {
      const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
      touch.current.usingTouch = isTouch;
      if (!isTouch) clearActiveTouches();
      const inModal = (e.target as Element | null)?.closest?.(
        '[data-playground-modal="true"], [data-overlay-container], dialog, [role="dialog"]',
      );
      if (inModal) {
        if (flushTimer) {
          window.clearTimeout(flushTimer);
          flushTimer = 0;
        }
        deferredTouch = isTouch;
        return;
      }
      clearDeferred();
      setShowTouchControls(isTouch);
    };

    const flushNow = () => {
      if (deferredTouch === null) return;
      const next = deferredTouch;
      clearDeferred();
      if (!next) clearActiveTouches();
      setShowTouchControls(next);
    };

    const scheduleFallbackFlush = () => {
      if (deferredTouch === null) return;
      if (flushTimer) window.clearTimeout(flushTimer);
      flushTimer = window.setTimeout(flushNow, 120);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (
        e.isComposing ||
        e.keyCode === 229 ||
        el?.isContentEditable ||
        el?.closest?.('input, textarea, select')
      ) {
        return;
      }
      if (
        e.key === 'Unidentified' ||
        e.key.startsWith('AudioVolume') ||
        e.key.startsWith('Media')
      ) {
        return;
      }
      clearDeferred();
      touch.current.usingTouch = false;
      clearActiveTouches();
      setShowTouchControls(false);
    };

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('click', flushNow, false);
    window.addEventListener('pointerup', scheduleFallbackFlush, true);
    window.addEventListener('pointercancel', scheduleFallbackFlush, true);
    window.addEventListener('blur', flushNow);
    window.addEventListener('keydown', onKeyDown, true);

    return () => {
      clearDeferred();
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('click', flushNow, false);
      window.removeEventListener('pointerup', scheduleFallbackFlush, true);
      window.removeEventListener('pointercancel', scheduleFallbackFlush, true);
      window.removeEventListener('blur', flushNow);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [touch]);

  return showTouchControls;
}

const showPressed = (el: HTMLElement, pressed: boolean) => {
  el.style.opacity = pressed ? '0.9' : '';
};

export function FloatingStick({
  touch,
  radius = 58,
  axis = 'x',
  className = '',
  style,
}: {
  touch: React.MutableRefObject<TouchState>;
  radius?: number;
  axis?: 'xy' | 'x';
  className?: string;
  style?: React.CSSProperties;
}) {
  const pointerId = useRef<number | null>(null);
  const origin = useRef({x: 0, y: 0});
  const baseRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);

  const centerStick = () => {
    Object.assign(touch.current, {stickX: 0, stickY: 0, stickActive: false});
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate(0px, 0px)';
    }
  };

  useEffect(
    () => () => {
      Object.assign(touch.current, {stickX: 0, stickY: 0, stickActive: false});
    },
    [touch],
  );

  const release = (e: React.PointerEvent) => {
    if (e.pointerId !== pointerId.current) return;
    pointerId.current = null;
    centerStick();
    if (baseRef.current) {
      Object.assign(baseRef.current.style, {left: '50%', top: '50%'});
    }
  };

  return (
    <div
      className={`absolute touch-none select-none pointer-events-auto ${className}`}
      style={{WebkitTouchCallout: 'none', ...style}}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        e.stopPropagation();
        pointerId.current = e.pointerId;
        if (e.currentTarget.isConnected) {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore capture errors on synthetic pointers
          }
        }
        origin.current = {x: e.clientX, y: e.clientY};
        const rect = e.currentTarget.getBoundingClientRect();
        const half = 56;
        if (baseRef.current) {
          const cx = Math.max(
            half,
            Math.min(Math.max(half, rect.width - half), e.clientX - rect.left),
          );
          const cy = Math.max(
            half,
            Math.min(Math.max(half, rect.height - half), e.clientY - rect.top),
          );
          baseRef.current.style.left = `${cx}px`;
          baseRef.current.style.top = `${cy}px`;
        }
        centerStick();
        touch.current.stickActive = true;
      }}
      onPointerMove={(e) => {
        if (e.pointerId !== pointerId.current) return;
        const dx = e.clientX - origin.current.x;
        const dy = axis === 'x' ? 0 : e.clientY - origin.current.y;
        const len = Math.hypot(dx, dy);
        const k = len > radius ? radius / len : 1;
        touch.current.stickX = (dx * k) / radius;
        touch.current.stickY = (dy * k) / radius;
        if (knobRef.current) {
          knobRef.current.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
        }
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}>
      <div
        ref={baseRef}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-28 h-28 rounded-full border-2 border-amber-300/75 bg-slate-900/55 shadow-lg opacity-65 flex items-center justify-center"
        style={{left: '50%', top: '50%'}}>
        <div className="pointer-events-none absolute inset-x-2 flex justify-between text-[10px] font-bold text-amber-200/80 select-none">
          <span>CCW</span>
          <span>CW</span>
        </div>
        <div
          ref={knobRef}
          className="absolute left-1/2 top-1/2 -ml-6 -mt-6 w-12 h-12 rounded-full border-2 border-amber-100 bg-gradient-to-br from-amber-300/90 to-emerald-400/90 shadow-md"
        />
      </div>
    </div>
  );
}

export function TapButton({
  touch,
  name,
  className = '',
  children,
}: {
  touch: React.MutableRefObject<TouchState>;
  name: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const unpress = (e: React.PointerEvent<HTMLButtonElement>) =>
    showPressed(e.currentTarget, false);

  return (
    <button
      type="button"
      className={`touch-none select-none pointer-events-auto opacity-65 ${className}`}
      style={{WebkitTouchCallout: 'none'}}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.currentTarget.isConnected) {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore capture errors
          }
        }
        touch.current.taps[name] = (touch.current.taps[name] ?? 0) + 1;
        showPressed(e.currentTarget, true);
        try {
          navigator.vibrate?.(10);
        } catch {
          // Vibration not available
        }
      }}
      onPointerUp={unpress}
      onPointerCancel={unpress}
      onLostPointerCapture={unpress}>
      {children}
    </button>
  );
}

/**
 * Full-playfield direct screen-touch steering layer (no visible rotation widget).
 * - Touching/holding the left half of the playfield rotates the Astrolabe Ring CCW (-1).
 * - Touching/holding the right half of the playfield rotates the Astrolabe Ring CW (+1).
 * - Tracks multiple touch pointers cleanly so rapid left/right alternation or sliding across
 *   center stays responsive without interfering with right-thumb Pulse/Flip buttons or top HUD.
 * - Desktop mouse clicks pass through to optional Pulse (left-click) / Flip (right-click) callbacks.
 */
export function DirectTouchSurface({
  touch,
  active,
  onMouseFire,
  onMouseFlip,
}: {
  touch: React.MutableRefObject<TouchState>;
  active: boolean;
  onMouseFire?: () => void;
  onMouseFlip?: () => void;
}) {
  const activePointers = useRef<Map<number, number>>(new Map());
  const pointerOrder = useRef<number[]>([]);

  const syncSteer = () => {
    const order = pointerOrder.current;
    if (order.length === 0) {
      touch.current.directSteer = 0;
      touch.current.directTouchActive = false;
      return;
    }
    const latestId = order[order.length - 1];
    const dir = activePointers.current.get(latestId) ?? 0;
    touch.current.directSteer = dir;
    touch.current.directTouchActive = dir !== 0;
  };

  const clearDirect = () => {
    activePointers.current.clear();
    pointerOrder.current = [];
    touch.current.directSteer = 0;
    touch.current.directTouchActive = false;
  };

  useEffect(() => {
    if (!active) {
      clearDirect();
    }
  }, [active]);

  useEffect(() => () => clearDirect(), [touch]);

  const computeSteer = (clientX: number, el: HTMLElement): number => {
    const rect = el.getBoundingClientRect();
    const midX = rect.left + rect.width * 0.5;
    return clientX < midX ? -1 : 1;
  };

  const release = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointers.current.has(e.pointerId)) return;
    activePointers.current.delete(e.pointerId);
    pointerOrder.current = pointerOrder.current.filter(
      (id) => id !== e.pointerId,
    );
    syncSteer();
  };

  if (!active) return null;

  return (
    <div
      className="absolute inset-0 z-10 touch-none select-none pointer-events-auto"
      style={{WebkitTouchCallout: 'none'}}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (e.pointerType === 'touch' || e.pointerType === 'pen') {
          if (e.currentTarget.isConnected) {
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // Ignore capture errors on synthetic pointers
            }
          }
          const dir = computeSteer(e.clientX, e.currentTarget);
          activePointers.current.set(e.pointerId, dir);
          pointerOrder.current = pointerOrder.current.filter(
            (id) => id !== e.pointerId,
          );
          pointerOrder.current.push(e.pointerId);
          syncSteer();
        } else if (e.pointerType === 'mouse') {
          if (e.button === 0) {
            onMouseFire?.();
          } else if (e.button === 2) {
            onMouseFlip?.();
          }
        }
      }}
      onPointerMove={(e) => {
        if (!activePointers.current.has(e.pointerId)) return;
        const dir = computeSteer(e.clientX, e.currentTarget);
        activePointers.current.set(e.pointerId, dir);
        syncSteer();
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    />
  );
}

export function useTouchReset(
  touch: React.MutableRefObject<TouchState>,
  resetKey?: unknown,
  showTouchControls?: boolean,
  isGameMenuOpen?: boolean,
) {
  useEffect(() => {
    touch.current = createTouchState(touch.current.usingTouch);
  }, [touch, resetKey, isGameMenuOpen]);

  useEffect(() => {
    if (showTouchControls === false) {
      touch.current = createTouchState(touch.current.usingTouch);
    }
  }, [touch, showTouchControls]);

  useEffect(() => {
    const reset = () => {
      touch.current = createTouchState(touch.current.usingTouch);
    };
    const onVisibility = () => {
      if (document.hidden) reset();
    };
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [touch]);
}
