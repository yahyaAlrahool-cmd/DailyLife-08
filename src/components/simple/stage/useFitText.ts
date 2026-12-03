import { useCallback, useLayoutEffect, useRef, useState } from "react";

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : () => {};

const DESIGN_MAX_FONT_PX = 56;
const DESIGN_MIN_FONT_PX = 12;

export interface UseFitTextOptions {
  minFontPx?: number;
  maxFontPx?: number;
  textKey: string | number;
}

export interface UseFitTextResult {
  containerRef: React.RefObject<HTMLDivElement | null>;
  measureRef: React.RefObject<HTMLDivElement | null>;
  fontSizePx: number;
  fitsAtMin: boolean;
}

export function useFitText({
  minFontPx = 18,
  maxFontPx = 48,
  textKey,
}: UseFitTextOptions): UseFitTextResult {
  const safeMin = Math.max(DESIGN_MIN_FONT_PX, Math.min(DESIGN_MAX_FONT_PX, Math.round(minFontPx)));
  const safeMax = Math.min(DESIGN_MAX_FONT_PX, Math.max(safeMin, Math.round(maxFontPx)));

  const containerRef = useRef<HTMLDivElement | null>(null);
  const measureRef = useRef<HTMLDivElement | null>(null);
  const lastLayoutRef = useRef<{
    availW: number;
    availH: number;
    textKey: string | number;
    safeMin: number;
    safeMax: number;
  } | null>(null);

  const initialSize = Math.max(safeMin, Math.min(safeMax, Math.round((safeMin + safeMax) / 2)));
  const [state, setState] = useState<{ fontSizePx: number; fitsAtMin: boolean }>({
    fontSizePx: initialSize,
    fitsAtMin: true,
  });

  const recompute = useCallback(
    (force = false) => {
      const container = containerRef.current;
      const measure = measureRef.current;
      if (!container || !measure) return;

      const availW = Math.floor(container.clientWidth);
      const availH = Math.floor(container.clientHeight);
      if (availW <= 0 || availH <= 0) {
        return;
      }

      const prevLayout = lastLayoutRef.current;
      if (
        !force &&
        prevLayout &&
        prevLayout.availW === availW &&
        prevLayout.availH === availH &&
        prevLayout.textKey === textKey &&
        prevLayout.safeMin === safeMin &&
        prevLayout.safeMax === safeMax
      ) {
        return;
      }

      lastLayoutRef.current = { availW, availH, textKey, safeMin, safeMax };

      // Check minimum size first
      measure.style.fontSize = `${safeMin}px`;
      const minFits = measure.scrollHeight <= availH + 1 && measure.scrollWidth <= availW + 1;
      if (!minFits) {
        setState((prev) =>
          prev.fontSizePx === safeMin && !prev.fitsAtMin
            ? prev
            : { fontSizePx: safeMin, fitsAtMin: false },
        );
        return;
      }

      // Binary search largest integer fontSize clamped strictly inside [safeMin, safeMax]
      let lo = safeMin;
      let hi = safeMax;
      let best = safeMin;

      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        measure.style.fontSize = `${mid}px`;
        const fits = measure.scrollHeight <= availH + 1 && measure.scrollWidth <= availW + 1;
        if (fits) {
          best = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }

      const clampedBest = Math.max(safeMin, Math.min(safeMax, best));
      measure.style.fontSize = `${clampedBest}px`;
      setState((prev) =>
        prev.fontSizePx === clampedBest && prev.fitsAtMin
          ? prev
          : { fontSizePx: clampedBest, fitsAtMin: true },
      );
    },
    [safeMin, safeMax, textKey],
  );

  useIsomorphicLayoutEffect(() => {
    recompute(true);

    if (typeof window === "undefined") return;
    const container = containerRef.current;
    let rafId: number | null = null;

    const scheduleRecompute = (force = false) => {
      if (rafId !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (typeof requestAnimationFrame === "function") {
        rafId = requestAnimationFrame(() => {
          rafId = null;
          recompute(force);
        });
      } else {
        recompute(force);
      }
    };

    const observer =
      container && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            scheduleRecompute(false);
          })
        : null;
    if (observer && container) {
      observer.observe(container);
    }

    const onViewportOrFullscreen = () => {
      scheduleRecompute(true);
    };

    window.addEventListener("resize", onViewportOrFullscreen);
    if (typeof document !== "undefined") {
      document.addEventListener("fullscreenchange", onViewportOrFullscreen);
    }
    const vv = window.visualViewport;
    vv?.addEventListener("resize", onViewportOrFullscreen);

    return () => {
      if (rafId !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      observer?.disconnect();
      window.removeEventListener("resize", onViewportOrFullscreen);
      if (typeof document !== "undefined") {
        document.removeEventListener("fullscreenchange", onViewportOrFullscreen);
      }
      vv?.removeEventListener("resize", onViewportOrFullscreen);
    };
  }, [recompute]);

  const clampedFontPx = Math.max(safeMin, Math.min(safeMax, state.fontSizePx));

  return {
    containerRef,
    measureRef,
    fontSizePx: clampedFontPx,
    fitsAtMin: state.fitsAtMin,
  };
}
