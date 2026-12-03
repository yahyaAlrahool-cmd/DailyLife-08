import { useEffect, useMemo } from "react";
import type { OxfordWord, StoryPart, Word350Entry } from "@/lib/simple/schemas";
import { findSuggestedWords, tokenizeSentenceWords } from "@/lib/simple/suggested-words";
import { audioManager } from "@/lib/simple/audio/audio-manager";
import { useRegisterSessionFooter } from "@/components/simple/SessionWorkspaceContext";
import { StageColumns } from "@/components/simple/stage/StageColumns";
import { FitText, type FitParagraph } from "@/components/simple/stage/FitText";

interface StageStep3PickWordsProps {
  story: StoryPart;
  words350: readonly Word350Entry[];
  oxford: readonly OxfordWord[];
  selectedWords: string[];
  onChangeSelectedWords: (nextWords: string[]) => void;
  onProgressReport?: (pickedCount: number, suggestedTotal: number) => void;
  onBackStep?: () => void;
  onPracticeWords: () => void;
}

export function StageStep3PickWords({
  story,
  words350,
  oxford,
  selectedWords,
  onChangeSelectedWords,
  onProgressReport,
  onBackStep,
  onPracticeWords,
}: StageStep3PickWordsProps) {
  const fullStoryText = useMemo(
    () => story.sentences.map((s) => s.text).join(" "),
    [story.sentences],
  );

  const selectedSet = useMemo(
    () => new Set(selectedWords.map((w) => w.toLowerCase())),
    [selectedWords],
  );

  const suggested = useMemo(
    () =>
      findSuggestedWords({
        text: fullStoryText,
        words350,
        oxford,
        alreadyKnownWords: selectedSet,
      }),
    [fullStoryText, words350, oxford, selectedSet],
  );

  const suggestedSet = useMemo(() => new Set(suggested.map((s) => s.normalized)), [suggested]);

  useEffect(() => {
    onProgressReport?.(selectedWords.length, Math.max(1, selectedWords.length + suggested.length));
  }, [selectedWords.length, suggested.length]);

  useEffect(() => {
    return () => {
      audioManager.stop();
    };
  }, []);

  const toggleWord = (word: string) => {
    const clean = word.toLowerCase();
    if (!clean) return;
    if (selectedSet.has(clean)) {
      onChangeSelectedWords(selectedWords.filter((w) => w.toLowerCase() !== clean));
    } else {
      audioManager.speakText(clean);
      onChangeSelectedWords([...selectedWords, clean]);
    }
  };

  const addAllSuggested = () => {
    const merged = new Set(selectedWords.map((w) => w.toLowerCase()));
    for (const s of suggested) merged.add(s.normalized);
    onChangeSelectedWords(Array.from(merged));
  };

  useRegisterSessionFooter(
    {
      backLabel: "Back",
      onBack: onBackStep ?? null,
      backDisabled: !onBackStep,
      primaryLabel: `Practice these words (${selectedWords.length})`,
      onPrimary: () => {
        audioManager.stop();
        onPracticeWords();
      },
      centerStat: `${selectedWords.length} selected`,
    },
    [selectedWords.length, onBackStep, onPracticeWords],
  );

  const fitParagraphs: FitParagraph[] = useMemo(() => {
    const groups: string[] = [];
    for (let i = 0; i < story.sentences.length; i += 4) {
      groups.push(
        story.sentences
          .slice(i, i + 4)
          .map((s) => s.text)
          .join(" "),
      );
    }
    return groups.map((groupText, gIdx) => {
      const tokens = tokenizeSentenceWords(groupText);
      return {
        id: `pick-para-${gIdx}`,
        text: groupText,
        render: () => (
          <p className="font-bold text-[#f4f1f0]">
            {tokens.map((tok, idx) => {
              if (!tok.isWord) {
                return <span key={idx}>{tok.raw}</span>;
              }
              const isPicked = selectedSet.has(tok.clean);
              const isSuggested = !isPicked && suggestedSet.has(tok.clean);

              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => toggleWord(tok.clean)}
                  aria-pressed={isPicked}
                  className={`inline rounded-[10px] px-1.5 py-0.5 align-baseline transition-colors focus-visible:outline-2 focus-visible:outline-[#2fd37a] ${
                    isPicked
                      ? "border border-[#2fd37a] bg-[#2fd37a]/15 text-[#f4f1f0]"
                      : isSuggested
                        ? "border-b-2 border-dashed border-[#ffb454] hover:bg-[#ffb454]/10"
                        : "hover:bg-[#231f21]"
                  }`}
                >
                  {tok.raw}
                </button>
              );
            })}
          </p>
        ),
      };
    });
  }, [story.sentences, selectedSet, suggestedSet]);

  const mainStoryPanel = (
    <div className="dh-simple-card flex h-full min-h-0 flex-col overflow-hidden p-5 sm:p-6">
      <FitText minFontPx={24} maxFontPx={56} paragraphs={fitParagraphs} textKey={story.id} />
    </div>
  );

  const sidePanel = (
    <div className="flex flex-col gap-3">
      <div className="dh-simple-card flex flex-col gap-3 p-4 sm:p-5">
        <h2 className="text-sm font-bold text-[#f4f1f0]">Selected {selectedWords.length} words</h2>
        {selectedWords.length === 0 ? (
          <p className="text-xs text-[#a8a2a3]">
            Tap any word in the story or pick from suggestions below.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {selectedWords.slice(0, 14).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => toggleWord(w)}
                aria-label={`Remove ${w}`}
                className="inline-flex min-h-[36px] items-center rounded-full bg-[#2fd37a] px-3.5 text-xs font-bold text-[#072213]"
              >
                {w}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="dh-simple-card flex flex-col gap-3 p-4 sm:p-5">
        <div className="space-y-2.5">
          <h2 className="text-sm font-bold text-[#f4f1f0]">Suggested for you</h2>
          {suggested.length === 0 ? (
            <p className="text-xs text-[#a8a2a3]">All matching story words added.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {suggested.slice(0, 10).map((s) => (
                <button
                  key={s.normalized}
                  type="button"
                  onClick={() => toggleWord(s.normalized)}
                  className="inline-flex min-h-[36px] items-center rounded-full border border-dashed border-[#ffb454] px-3.5 text-xs font-semibold text-[#f4f1f0] hover:bg-[#ffb454]/10"
                >
                  {s.token.toLowerCase()}
                </button>
              ))}
            </div>
          )}
        </div>
        {suggested.length > 0 && (
          <button
            type="button"
            onClick={addAllSuggested}
            className="dh-simple-btn dh-simple-btn-surface w-full text-xs"
          >
            Add all suggested
          </button>
        )}
      </div>

      <div className="dh-simple-card flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs text-[#a8a2a3]">
        <div className="flex items-center gap-2">
          <span className="h-3.5 w-5 rounded border border-[#2fd37a]" aria-hidden="true" />
          <span>Your picks</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-5 border-b-2 border-dashed border-[#ffb454]" aria-hidden="true" />
          <span>Suggested words</span>
        </div>
      </div>
    </div>
  );

  return <StageColumns layout="aside" main={mainStoryPanel} side={sidePanel} />;
}
