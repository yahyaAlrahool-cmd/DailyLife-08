import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { GripHorizontal, Minimize2, RotateCcw, SlidersHorizontal, X } from "lucide-react";

interface HelperDockProps {
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
  className?: string;
}

export function HelperDock({
  title,
  open,
  onOpenChange,
  children,
  className = "",
}: HelperDockProps) {
  const [minimized, setMinimized] = useState(false);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);

  const dockRef = useRef<HTMLDivElement | null>(null);
  const offsetRef = useRef(offset);
  offsetRef.current = offset;
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const mountedRef = useRef(true);

  const detachListeners = useCallback(() => {
    if (dragCleanupRef.current) {
      dragCleanupRef.current();
      dragCleanupRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      detachListeners();
    };
  }, [detachListeners]);

  useEffect(() => {
    if (!open) {
      setMinimized(false);
    }
  }, [open]);

  const clampOffset = useCallback((nextX: number, nextY: number): { x: number; y: number } => {
    if (typeof window === "undefined") return { x: nextX, y: nextY };
    const elWidth = dockRef.current?.offsetWidth ?? 280;
    const elHeight = dockRef.current?.offsetHeight ?? 200;
    const maxLeft = Math.max(240, window.innerWidth - elWidth - 24);
    const maxDown = Math.max(120, window.innerHeight - elHeight - 96);
    return {
      x: Math.max(-maxLeft, Math.min(8, Math.round(nextX))),
      y: Math.max(-36, Math.min(maxDown, Math.round(nextY))),
    };
  }, []);

  const handleDragStart = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button > 0) return;
    if ((e.target as HTMLElement | null)?.closest("button")) return;
    if (typeof window === "undefined") return;

    detachListeners();
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const baseOffset = offsetRef.current;
    setDragging(true);

    const onMove = (ev: PointerEvent) => {
      if (!mountedRef.current) return;
      const dx = ev.clientX - startClientX;
      const dy = ev.clientY - startClientY;
      setOffset(clampOffset(baseOffset.x + dx, baseOffset.y + dy));
    };

    const onEnd = () => {
      detachListeners();
      if (mountedRef.current) {
        setDragging(false);
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
    dragCleanupRef.current = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
    };
  };

  const handleDragKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 32 : 12;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      setOffset((o) => clampOffset(o.x - step, o.y));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setOffset((o) => clampOffset(o.x + step, o.y));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setOffset((o) => clampOffset(o.x, o.y - step));
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setOffset((o) => clampOffset(o.x, o.y + step));
    }
  };

  if (!open) return null;

  const isMoved = offset.x !== 0 || offset.y !== 0;

  return (
    <aside
      ref={dockRef}
      aria-label={title}
      data-dragging={dragging ? "true" : undefined}
      style={{ transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` }}
      className={`dh-helper-dock fixed right-4 top-[72px] z-40 rounded-[16px] border border-[#2b2728] bg-[#1b1819] shadow-2xl ${
        minimized ? "w-auto" : "w-[min(320px,calc(100vw-2rem))]"
      } ${className}`}
    >
      <div
        role="group"
        tabIndex={0}
        aria-label={`Move ${title} panel with pointer or arrow keys`}
        onPointerDown={handleDragStart}
        onKeyDown={handleDragKeyDown}
        className="flex cursor-grab items-center justify-between gap-2 px-3.5 py-2.5 active:cursor-grabbing"
      >
        <div className="flex min-w-0 items-center gap-2">
          <GripHorizontal className="size-3.5 shrink-0 text-[#5d5658]" aria-hidden="true" />
          <SlidersHorizontal className="size-3.5 shrink-0 text-[#2fd37a]" aria-hidden="true" />
          <span className="truncate text-xs font-bold text-[#f4f1f0]">{title}</span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {isMoved && (
            <button
              type="button"
              onClick={() => setOffset({ x: 0, y: 0 })}
              aria-label="Reset bar position"
              title="Reset position"
              className="flex size-7 items-center justify-center rounded-lg text-[#a8a2a3] hover:bg-[#231f21] hover:text-[#f4f1f0]"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setMinimized((v) => !v)}
            aria-label={minimized ? `Expand ${title}` : `Minimize ${title}`}
            title={minimized ? "Show" : "Minimize"}
            className="flex size-7 items-center justify-center rounded-lg text-[#a8a2a3] hover:bg-[#231f21] hover:text-[#f4f1f0]"
          >
            <Minimize2 className="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label={`Hide ${title}`}
            title="Hide"
            className="flex size-7 items-center justify-center rounded-lg text-[#a8a2a3] hover:bg-[#231f21] hover:text-[#f4f1f0]"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {!minimized && (
        <div className="border-t border-[#2b2728] px-3.5 py-3 text-left">{children}</div>
      )}
    </aside>
  );
}
