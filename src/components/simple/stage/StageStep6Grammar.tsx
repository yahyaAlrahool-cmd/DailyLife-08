import { useEffect, useMemo, useState } from "react";
import { Check } from "lucide-react";
import type { GrammarProgressState, GrammarRule } from "@/lib/simple/schemas";
import {
  buildGrammarExercises,
  type GrammarExerciseItem,
  type GrammarExerciseType,
} from "@/lib/simple/grammar-exercises";
import { findGrammarRule, getGrammarStageNode, sampleMixRuleIds } from "@/lib/simple/grammar-path";
import { resolveDisplayArabic } from "@/lib/simple/arabic";
import { createPathFsrsCard, reviewPathFsrsCard } from "@/lib/path/fsrs";
import {
  useHasSessionFooter,
  useRegisterSessionFooter,
} from "@/components/simple/SessionWorkspaceContext";
import { StageColumns } from "@/components/simple/stage/StageColumns";
import { ArabicText } from "@/components/simple/stage/ArabicText";
import { TapTranslate } from "@/components/simple/stage/TapTranslate";
import { DraggableWordBuilder } from "@/components/simple/stage/DraggableWordBuilder";

interface StageStep6GrammarProps {
  grammarStageId: number;
  grammarRules: readonly GrammarRule[];
  grammarState: GrammarProgressState;
  showArabic?: boolean;
  showDraftArabic?: boolean;
  overrideKind?: "intro" | "review" | "mix";
  allowedTypes?: readonly GrammarExerciseType[];
  exerciseCount?: number;
  initialShowingIntro?: boolean;
  initialItemIndex?: number;
  onSaveGrammarProgress: (next: Partial<GrammarProgressState>) => Promise<unknown>;
  onRecordCounts: (correct: number, total: number) => void;
  onProgressReport?: (showingIntro: boolean, itemIdx: number, totalItems: number) => void;
  onBackStep?: () => void;
  onCompleteStep: () => void;
}

export function StageStep6Grammar({
  grammarStageId,
  grammarRules,
  grammarState,
  showArabic = true,
  showDraftArabic = true,
  overrideKind,
  allowedTypes,
  exerciseCount,
  initialShowingIntro,
  initialItemIndex = 0,
  onSaveGrammarProgress,
  onRecordCounts,
  onProgressReport,
  onBackStep,
  onCompleteStep,
}: StageStep6GrammarProps) {
  const node = getGrammarStageNode(grammarStageId);
  const kind = overrideKind ?? node.kind;
  const primaryRule = findGrammarRule(grammarRules, node.primaryRuleId);
  const hasSessionFooter = useHasSessionFooter();

  const selectedMixRules = useMemo(() => {
    if (kind !== "mix") return [primaryRule];
    const sampledIds = sampleMixRuleIds({
      allowedRuleIds: node.includedRuleIds,
      count: 3,
      grammarState,
      seed: grammarStageId * 17 + 5,
    });
    return sampledIds.map((id) => findGrammarRule(grammarRules, id));
  }, [kind, primaryRule, node.includedRuleIds, grammarState, grammarStageId]);

  const exercises = useMemo(
    () =>
      buildGrammarExercises({
        rules: selectedMixRules,
        ...(allowedTypes ? { allowedTypes } : {}),
        count: exerciseCount ?? (kind === "mix" ? 8 : 5),
      }),
    [selectedMixRules, allowedTypes, exerciseCount, kind],
  );

  const [showingIntroCard, setShowingIntroCard] = useState(
    initialShowingIntro !== undefined ? initialShowingIntro : kind === "intro",
  );
  const [itemIdx, setItemIdx] = useState(() =>
    Math.max(0, Math.min(Math.max(0, exercises.length - 1), initialItemIndex)),
  );
  const [correctCount, setCorrectCount] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [isRight, setIsRight] = useState(false);

  const currentItem: GrammarExerciseItem | undefined = exercises[itemIdx];

  useEffect(() => {
    onProgressReport?.(showingIntroCard, itemIdx + 1, exercises.length);
  }, [showingIntroCard, itemIdx, exercises.length]);

  const handleCheckAnswer = async (isCorrectAnswer: boolean) => {
    if (!currentItem || checked) return;
    setChecked(true);
    setIsRight(isCorrectAnswer);

    const nextCorrect = isCorrectAnswer ? correctCount + 1 : correctCount;
    if (isCorrectAnswer) {
      setCorrectCount(nextCorrect);
    }
    const answeredSoFar = itemIdx + 1;
    onRecordCounts(nextCorrect, answeredSoFar);

    const key = String(currentItem.ruleId);
    const prevAttempts = grammarState.ruleAttempts[key] ?? 0;
    const prevAcc = grammarState.ruleAccuracy[key] ?? 100;
    const itemScore = isCorrectAnswer ? 100 : 0;
    const nextAcc = Math.round((prevAcc * prevAttempts + itemScore) / (prevAttempts + 1));

    const existingCard =
      grammarState.ruleFsrsCards[key] ??
      createPathFsrsCard({
        id: `grammar-rule-${key}`,
        itemType: "block",
        itemId: key,
        label: currentItem.ruleTitle,
      });
    const nextCard = reviewPathFsrsCard(existingCard, isCorrectAnswer ? "Good" : "Again");

    await onSaveGrammarProgress({
      ruleAccuracy: { ...grammarState.ruleAccuracy, [key]: nextAcc },
      ruleAttempts: { ...grammarState.ruleAttempts, [key]: prevAttempts + 1 },
      ruleFsrsCards: { ...grammarState.ruleFsrsCards, [key]: nextCard },
    });
  };

  const goNextItem = async () => {
    setChecked(false);
    setIsRight(false);
    setSelectedChoice(null);

    if (itemIdx < exercises.length - 1) {
      setItemIdx((i) => i + 1);
    } else {
      const completedIds = grammarState.completedGrammarStageIds.includes(node.stageId)
        ? grammarState.completedGrammarStageIds
        : [...grammarState.completedGrammarStageIds, node.stageId];
      await onSaveGrammarProgress({
        completedGrammarStageIds: completedIds,
      });
      onCompleteStep();
    }
  };

  useRegisterSessionFooter(
    showingIntroCard
      ? {
          backLabel: "Back",
          onBack: onBackStep ?? null,
          backDisabled: !onBackStep,
          primaryLabel: `Start ${exercises.length} practice items`,
          onPrimary: () => setShowingIntroCard(false),
          centerStat: `Rule ${primaryRule.id}`,
        }
      : {
          backLabel: "Back",
          onBack: () => {
            if (itemIdx > 0) {
              setChecked(false);
              setIsRight(false);
              setSelectedChoice(null);
              setItemIdx((i) => i - 1);
            } else if (kind === "intro") {
              setShowingIntroCard(true);
            } else {
              onBackStep?.();
            }
          },
          backDisabled: itemIdx === 0 && kind !== "intro" && !onBackStep,
          primaryLabel: itemIdx < exercises.length - 1 ? "Next question" : "Next: Free writing",
          primaryDisabled: !checked,
          onPrimary: () => {
            if (checked) {
              void goNextItem();
            }
          },
          pageIndex: itemIdx,
          totalPages: exercises.length,
          centerStat: `${itemIdx + 1} of ${exercises.length}`,
        },
    [showingIntroCard, exercises.length, primaryRule.id, itemIdx, kind, checked, onBackStep],
  );

  /* ---------------- INTRO RULE EXPLANATION CARD ---------------- */
  if (showingIntroCard) {
    const titleAr = resolveDisplayArabic(showArabic, primaryRule.titleEn, primaryRule.titleAr, {
      showDraftArabic,
      kind: "any",
    });

    const introMain = (
      <div className="dh-fade-up flex h-full min-h-0 flex-col justify-center gap-4 pb-[6vh]">
        <p className="text-xs font-semibold text-[#2fd37a]">
          Rule {primaryRule.id} of 17 · Grammar Stage {node.stageId}
        </p>

        <h2 className="text-[clamp(28px,3.6vw,52px)] font-extrabold leading-[1.15] text-[#f4f1f0]">
          {primaryRule.titleEn}
        </h2>

        {titleAr && (
          <ArabicText text={titleAr.text} source={titleAr.source} fontSizePx={20} muted />
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          {primaryRule.formula.split("·").map((chunk, i) => (
            <span
              key={i}
              className={`rounded-[12px] px-4 py-2 text-sm font-bold ${
                i === 0
                  ? "bg-[#2fd37a] text-[#072213]"
                  : "border border-[#2b2728] bg-[#1b1819] text-[#f4f1f0]"
              }`}
            >
              {chunk.trim()}
            </span>
          ))}
        </div>

        <p className="max-w-[65ch] text-[clamp(16px,1.4vw,22px)] leading-relaxed text-[#a8a2a3]">
          {primaryRule.usage}
        </p>

        {!hasSessionFooter && (
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setShowingIntroCard(false)}
              className="dh-simple-btn dh-simple-btn-primary"
            >
              Start {exercises.length} practice items
            </button>
          </div>
        )}
      </div>
    );

    const introSide = (
      <div className="dh-simple-card flex flex-col gap-3 p-5 sm:p-6">
        <p className="text-xs font-semibold text-[#a8a2a3]">Examples</p>
        <div className="flex flex-col gap-2.5">
          {primaryRule.examples.map((ex, i) => (
            <div key={i} className="rounded-[14px] border border-[#2b2728] bg-[#0f0d0e] px-4 py-3">
              <TapTranslate
                englishText={ex.en}
                verifiedArabic={ex.ar}
                showArabic={showArabic}
                showDraftArabic={showDraftArabic}
                kind="sentence"
                englishClassName="text-[clamp(16px,1.4vw,22px)] font-bold text-[#f4f1f0]"
              />
            </div>
          ))}
        </div>
      </div>
    );

    return <StageColumns layout="equal" main={introMain} side={introSide} />;
  }

  if (!currentItem) return null;

  const activeRule = findGrammarRule(grammarRules, currentItem.ruleId);

  const ruleReminderCard = (
    <div className="dh-simple-card flex flex-col gap-4 p-5 sm:p-6">
      <div className="space-y-3">
        <p className="text-xs font-bold uppercase tracking-wider text-[#a8a2a3]">Rule reminder</p>
        <p className="text-lg font-extrabold text-[#f4f1f0]">{activeRule.titleEn}</p>
        <p className="text-base font-bold text-[#2fd37a]">{activeRule.formula}</p>
        <p className="text-sm leading-relaxed text-[#a8a2a3]">{activeRule.usage}</p>
      </div>

      {kind === "intro" && (
        <button
          type="button"
          onClick={() => setShowingIntroCard(true)}
          className="dh-simple-btn dh-simple-btn-surface w-full text-xs"
        >
          Review rule explanation
        </button>
      )}
    </div>
  );

  /* ---------------- PRACTICE EXERCISES ---------------- */
  const exerciseMain = (
    <div className="dh-fade-up flex h-full min-h-0 flex-col gap-3 overflow-hidden">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {selectedMixRules.map((r) => (
          <span
            key={r.id}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
              r.id === currentItem.ruleId
                ? "bg-[#2fd37a] text-[#072213]"
                : "border border-[#2b2728] bg-[#1b1819] text-[#f4f1f0]"
            }`}
          >
            Rule {r.id} · {r.titleEn}
          </span>
        ))}
      </div>

      <div className="flex min-h-0 flex-1 flex-col justify-center gap-5 pb-[6vh]">
        <p className="max-w-[65ch] text-[clamp(22px,2.2vw,36px)] font-bold leading-snug text-[#f4f1f0]">
          {currentItem.prompt}{" "}
          <span className="text-[#a8a2a3]">
            · {itemIdx + 1} of {exercises.length}
          </span>
        </p>

        {/* Fill Gap or Fix Error */}
        {(currentItem.type === "fill_gap" || currentItem.type === "fix_error") && (
          <div className="flex flex-col gap-3">
            {currentItem.options.map((opt) => {
              const isPicked = selectedChoice === opt;
              const isCorrect =
                opt.toLowerCase().trim() === currentItem.correctAnswer.toLowerCase().trim();
              const showRight = checked && isCorrect;
              const showWrong = checked && isPicked && !isCorrect;

              return (
                <button
                  key={opt}
                  type="button"
                  disabled={checked}
                  onClick={() => {
                    setSelectedChoice(opt);
                    void handleCheckAnswer(isCorrect);
                  }}
                  className={`dh-option-row flex w-full items-center justify-between rounded-[14px] border text-left font-bold transition-colors ${
                    showRight
                      ? "dh-correct-anim border-[#2fd37a] bg-[#2fd37a]/15 text-[#2fd37a]"
                      : showWrong
                        ? "dh-wrong-shake border-[#ff5d5d] bg-[#ff5d5d]/15 text-[#ff5d5d]"
                        : "border-[#2b2728] bg-[#1b1819] text-[#f4f1f0] hover:bg-[#231f21]"
                  }`}
                >
                  <span>{opt}</span>
                  {showRight && <Check className="size-5 shrink-0" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        )}

        {/* Word Order Builder (Drag and drop + tap + keyboard) */}
        {currentItem.type === "word_order" && (
          <DraggableWordBuilder
            key={currentItem.id}
            tokens={currentItem.options}
            expectedTokens={
              currentItem.orderedTokens ??
              currentItem.correctAnswer.trim().split(/\s+/).filter(Boolean)
            }
            mode="words"
            checked={checked}
            onCheckResult={(res) => {
              void handleCheckAnswer(res.isCorrect);
            }}
          />
        )}

        {/* Scramble (Drag and drop + tap + keyboard letter tiles) */}
        {currentItem.type === "scramble" && (
          <DraggableWordBuilder
            key={currentItem.id}
            tokens={currentItem.scrambledLetters ?? currentItem.correctAnswer.split("")}
            expectedTokens={currentItem.correctAnswer.split("")}
            mode="letters"
            checked={checked}
            onCheckResult={(res) => {
              void handleCheckAnswer(res.isCorrect);
            }}
          />
        )}

        {checked && (
          <div className="dh-simple-card dh-fade-up flex shrink-0 flex-wrap items-center justify-between gap-3 p-4">
            <div>
              {currentItem.type === "fill_gap" || currentItem.type === "fix_error" ? (
                <p className={`text-sm font-bold ${isRight ? "text-[#2fd37a]" : "text-[#ff5d5d]"}`}>
                  {isRight ? "Correct!" : `Answer: ${currentItem.correctAnswer}`}
                </p>
              ) : (
                <p className={`text-sm font-bold ${isRight ? "text-[#2fd37a]" : "text-[#ff5d5d]"}`}>
                  {isRight ? "Correct!" : "Review the correct order above."}
                </p>
              )}
              <p className="mt-1 text-xs text-[#a8a2a3]">{currentItem.explanation}</p>
            </div>
            {!hasSessionFooter && (
              <button
                type="button"
                onClick={() => void goNextItem()}
                className="dh-simple-btn dh-simple-btn-primary"
              >
                {itemIdx < exercises.length - 1 ? "Next question" : "Continue"}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return <StageColumns main={exerciseMain} side={ruleReminderCard} />;
}
