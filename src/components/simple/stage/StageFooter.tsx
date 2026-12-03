import type { SessionFooterState } from "@/components/simple/SessionWorkspaceContext";
import { formatMmSs } from "@/lib/simple/session-timer";
import { UI_STRINGS, pickUi, type UiLang } from "@/content/simple/ui-strings";

interface StageFooterProps {
  footerState: SessionFooterState;
  remainingSec?: number | null;
  fallbackStat?: string;
  uiLang?: UiLang;
  onFallbackBack?: () => void;
  fallbackBackDisabled?: boolean;
  onFallbackPrimary?: () => void;
}

export function StageFooter({
  footerState,
  remainingSec = null,
  fallbackStat = "",
  uiLang = "en",
  onFallbackBack,
  fallbackBackDisabled = false,
  onFallbackPrimary,
}: StageFooterProps) {
  const resolvedBackLabel = footerState.backLabel ?? pickUi(UI_STRINGS.session.back, uiLang);
  const resolvedPrimaryLabel = footerState.primaryLabel ?? pickUi(UI_STRINGS.session.next, uiLang);
  const backDisabled =
    Boolean(footerState.backDisabled) || (!footerState.onBack && fallbackBackDisabled);

  return (
    <footer className="shrink-0 border-t border-[#2b2728] bg-[#0f0d0e]/95 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-2.5 sm:px-8 lg:px-10">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-2 sm:gap-3">
        <button
          type="button"
          disabled={backDisabled}
          onClick={() => {
            if (footerState.onBack) {
              footerState.onBack();
            } else {
              onFallbackBack?.();
            }
          }}
          className="dh-simple-btn dh-simple-btn-surface min-h-[48px] shrink-0 px-4"
          aria-label={resolvedBackLabel}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m15 18-6-6 6-6" />
          </svg>
          <span>{resolvedBackLabel}</span>
        </button>

        <div className="flex min-w-0 items-center justify-center gap-3">
          {footerState.totalPages && footerState.totalPages > 1 && (
            <div
              className="hidden items-center justify-center gap-1.5 sm:flex"
              aria-label={`Item ${(footerState.pageIndex ?? 0) + 1} of ${footerState.totalPages}`}
            >
              {Array.from({ length: Math.min(footerState.totalPages, 10) }, (_, idx) => {
                const totalP = footerState.totalPages!;
                const mappedIdx = totalP <= 10 ? idx : Math.round((idx / 9) * (totalP - 1));
                const active =
                  totalP <= 10
                    ? idx === (footerState.pageIndex ?? 0)
                    : Math.abs(mappedIdx - (footerState.pageIndex ?? 0)) <= 0;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => footerState.onJumpPage?.(mappedIdx)}
                    aria-label={`Go to item ${mappedIdx + 1}`}
                    className={`h-2 rounded-full transition-all ${
                      active ? "w-5 bg-[#2fd37a]" : "w-2 bg-[#5d5658]"
                    }`}
                  />
                );
              })}
            </div>
          )}

          <div
            dir={uiLang === "ar" ? "rtl" : "ltr"}
            className="dh-simple-tabular inline-flex shrink-0 items-center gap-2 rounded-full border border-[#2b2728] bg-[#1b1819] px-3.5 py-2 text-xs font-semibold text-[#f4f1f0]"
          >
            {remainingSec !== null && (
              <>
                <span>
                  {formatMmSs(remainingSec)} {pickUi(UI_STRINGS.session.left, uiLang)}
                </span>
                <span className="text-[#5d5658]">·</span>
              </>
            )}
            <span className="text-[#2fd37a]">{footerState.centerStat ?? fallbackStat}</span>
          </div>

          <span className="dh-arrow-hint shrink-0 text-xs font-medium text-[#5d5658]">
            {pickUi(UI_STRINGS.session.arrowHint, uiLang)}
          </span>
        </div>

        {!footerState.hidePrimary && (
          <button
            type="button"
            disabled={Boolean(footerState.primaryDisabled)}
            onClick={() => {
              if (footerState.onPrimary) {
                footerState.onPrimary();
              } else {
                onFallbackPrimary?.();
              }
            }}
            className="dh-simple-btn dh-simple-btn-primary min-h-[48px] shrink-0 px-5"
          >
            <span>{resolvedPrimaryLabel}</span>
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
        )}
      </div>
    </footer>
  );
}
