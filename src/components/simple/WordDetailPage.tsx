import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Check, Mic, RefreshCw, RotateCcw, Volume2, X } from "lucide-react";
import { useSimpleStore } from "@/lib/simple/store/useSimpleStore";
import { audioManager } from "@/lib/simple/audio/audio-manager";
import { resolveDisplayArabic } from "@/lib/simple/arabic";
import { useSpeechRecognition } from "@/lib/simple/useSpeechRecognition";
import { loadOxfordLevels, loadWords350 } from "@/lib/simple/data";
import type { OxfordWord, Word350Entry } from "@/lib/simple/schemas";
import { scoreSpokenWordMatch } from "@/lib/simple/typing-matcher";
import {
  buildWordQuizQuestion,
  deriveWordStatus,
  formatWordSourceTag,
  rateMyWordWithFsrs,
} from "@/lib/simple/word-bank";
import {
  resolvePracticeFeedback,
  type PracticeFeedbackResolution,
} from "@/lib/simple/practice-feedback";
import { SimpleConfirmDialog } from "@/components/simple/SimpleConfirmDialog";
import { ArabicText } from "@/components/simple/stage/ArabicText";
import { TapTranslate } from "@/components/simple/stage/TapTranslate";
import { InlineTextTypist } from "@/components/simple/stage/InlineTextTypist";
import { PracticeFeedbackPanel } from "@/components/simple/stage/PracticeFeedbackPanel";
import { UI_STRINGS, pickUi } from "@/content/simple/ui-strings";

type DrillMode = "listen" | "say" | "type" | "quiz";

export function WordDetailPage({ wordId }: { wordId: string }) {
  const { myWords, settings, upsertWord, recordMistake } = useSimpleStore();
  const lang = settings.uiLang;
  const record = myWords.find((w) => w.id === wordId);

  const [drill, setDrill] = useState<DrillMode>("type");
  const [typeMatched, setTypeMatched] = useState(false);
  const [typeResetNonce, setTypeResetNonce] = useState(0);
  const [typeFocusSignal, setTypeFocusSignal] = useState(0);
  const [sayMatch, setSayMatch] = useState<number | null>(null);
  const [quizAnswer, setQuizAnswer] = useState<{
    chosenIdx: number;
    isCorrect: boolean;
    userAnswer: string;
    feedback: PracticeFeedbackResolution;
  } | null>(null);
  const [confirmRestartOpen, setConfirmRestartOpen] = useState(false);
  const [nextReviewLabel, setNextReviewLabel] = useState("soon");

  const [words350, setWords350] = useState<Word350Entry[]>([]);
  const [oxford, setOxford] = useState<OxfordWord[]>([]);

  const speech = useSpeechRecognition({
    continuous: false,
    interimResults: false,
    lang: "en-US",
    onFinalSegment: (segment) => {
      if (!record) return;
      const score = scoreSpokenWordMatch(record.word, segment);
      setSayMatch(score);
      void upsertWord(rateMyWordWithFsrs(record, score >= 75 ? "Good" : "Hard"));
    },
  });

  useEffect(() => {
    let active = true;
    void Promise.all([loadWords350(), loadOxfordLevels()]).then(([w, o]) => {
      if (!active) return;
      setWords350(w);
      setOxford(o);
    });
    return () => {
      active = false;
      audioManager.stop();
    };
  }, []);

  useEffect(() => {
    if (!record) return;
    const days = Math.max(
      0,
      Math.ceil((new Date(record.fsrsCard.dueAt).getTime() - Date.now()) / 86_400_000),
    );
    setNextReviewLabel(days === 0 ? "due today" : days === 1 ? "tomorrow" : `in ${days}d`);
  }, [record]);

  const quiz = useMemo(() => {
    if (!record) return null;
    return buildWordQuizQuestion({
      targetWord: record.word,
      sentence: record.examples[0] ?? record.meaningEn,
      words350,
      oxford,
      myWords,
    });
  }, [record, words350, oxford, myWords]);

  if (!record) {
    return (
      <div className="dh-simple-card mx-auto max-w-md space-y-4 p-6 text-center">
        <h1 className="text-2xl font-extrabold text-[#f4f1f0]">Word not found</h1>
        <p className="text-xs text-[#a8a2a3]">
          Pick words in Step 3 of a stage to practice and review them here.
        </p>
        <Link
          to="/words"
          dir={lang === "ar" ? "rtl" : "ltr"}
          className="dh-simple-btn dh-simple-btn-primary"
        >
          {pickUi(UI_STRINGS.words.backToAllWords, lang)}
        </Link>
      </div>
    );
  }

  const status = deriveWordStatus(record);
  const meaningAr = resolveDisplayArabic(settings.showArabic, record.word, record.meaningAr, {
    showDraftArabic: settings.showDraftArabic,
    kind: "word",
  });

  const handleStartSayIt = async () => {
    setDrill("say");
    setSayMatch(null);
    audioManager.stop();
    await speech.start({ continuous: false });
  };

  const handleRestartDrill = () => {
    audioManager.stop();
    speech.stop();
    setConfirmRestartOpen(false);
    setDrill("type");
    setTypeMatched(false);
    setTypeResetNonce((n) => n + 1);
    setSayMatch(null);
    setQuizAnswer(null);
    speech.setTranscript("");
  };

  return (
    <div className="dh-fade-up space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/words"
          dir={lang === "ar" ? "rtl" : "ltr"}
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#a8a2a3] hover:text-[#f4f1f0]"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>{pickUi(UI_STRINGS.words.backToAllWords, lang)}</span>
        </Link>

        <button
          type="button"
          dir={lang === "ar" ? "rtl" : "ltr"}
          onClick={() => setConfirmRestartOpen(true)}
          className="dh-simple-btn dh-simple-btn-surface min-h-[40px] px-3.5 text-xs"
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          <span>{pickUi(UI_STRINGS.session.restart, lang)}</span>
        </button>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-start">
        <div className="flex flex-col justify-center space-y-4">
          <span className="inline-flex w-fit items-center rounded-full border border-[#2b2728] bg-[#1b1819] px-3.5 py-1.5 text-xs font-semibold text-[#2fd37a]">
            {formatWordSourceTag(record.source)}
          </span>

          <div className="flex flex-wrap items-center gap-4">
            <div className="min-w-0 flex-1">
              <InlineTextTypist
                targetText={record.word}
                resetKey={`${record.id}-${typeResetNonce}`}
                focusSignal={typeFocusSignal}
                active={drill !== "quiz" && !confirmRestartOpen}
                modalOpen={confirmRestartOpen}
                autoAdvanceDelayMs={0}
                align="left"
                ariaLabel={`Type ${record.word}`}
                textClassName="text-[clamp(44px,6vw,88px)] font-extrabold leading-none tracking-tight"
                onDirtyChange={(dirty) => {
                  if (dirty && drill !== "type") {
                    speech.stop();
                    setDrill("type");
                  }
                }}
                onComplete={() => {
                  setTypeMatched(true);
                  void upsertWord(rateMyWordWithFsrs(record, "Good"));
                }}
              />
            </div>
            <button
              type="button"
              onClick={() => audioManager.speakText(record.word, settings.audioSpeed)}
              aria-label={`Listen to ${record.word}`}
              className="flex size-12 items-center justify-center rounded-full border border-[#2b2728] bg-[#1b1819] text-[#2fd37a] hover:bg-[#231f21]"
            >
              <Volume2 className="size-5" aria-hidden="true" />
            </button>
          </div>

          <p className="text-sm text-[#a8a2a3]">
            {record.pos} · {status} · next review {nextReviewLabel}
          </p>

          {meaningAr && (
            <ArabicText
              text={meaningAr.text}
              source={meaningAr.source}
              fontSizePx={20}
              muted={true}
            />
          )}

          {/* 4 Practice Action Tabs */}
          <div className="flex flex-wrap gap-2.5 pt-2">
            <button
              type="button"
              dir={lang === "ar" ? "rtl" : "ltr"}
              onClick={() => {
                speech.stop();
                setDrill("listen");
                audioManager.speakText(record.word, settings.audioSpeed);
              }}
              className={`dh-simple-btn min-h-[52px] px-5 text-sm ${
                drill === "listen" ? "dh-simple-btn-primary" : "dh-simple-btn-surface"
              }`}
            >
              {pickUi(UI_STRINGS.words.listen, lang)}
            </button>
            <button
              type="button"
              dir={lang === "ar" ? "rtl" : "ltr"}
              onClick={() => {
                if (speech.listening) {
                  speech.stop();
                } else {
                  void handleStartSayIt();
                }
              }}
              aria-pressed={speech.listening}
              className={`dh-simple-btn min-h-[52px] px-5 text-sm ${
                drill === "say" ? "dh-simple-btn-primary" : "dh-simple-btn-surface"
              } ${speech.listening ? "dh-mic-pulse" : ""}`}
            >
              <Mic className="size-4" aria-hidden="true" />
              <span>{speech.listening ? "..." : pickUi(UI_STRINGS.words.sayIt, lang)}</span>
            </button>
            <button
              type="button"
              dir={lang === "ar" ? "rtl" : "ltr"}
              onClick={() => {
                speech.stop();
                setDrill("type");
                if (typeMatched) {
                  setTypeMatched(false);
                  setTypeResetNonce((n) => n + 1);
                }
                setTypeFocusSignal((s) => s + 1);
              }}
              className={`dh-simple-btn min-h-[52px] px-5 text-sm ${
                drill === "type" ? "dh-simple-btn-primary" : "dh-simple-btn-surface"
              }`}
            >
              {pickUi(UI_STRINGS.words.typeIt, lang)}
            </button>
            <button
              type="button"
              dir={lang === "ar" ? "rtl" : "ltr"}
              onClick={() => {
                speech.stop();
                setQuizAnswer(null);
                setDrill("quiz");
              }}
              className={`dh-simple-btn min-h-[52px] px-5 text-sm ${
                drill === "quiz" ? "dh-simple-btn-primary" : "dh-simple-btn-surface"
              }`}
            >
              {pickUi(UI_STRINGS.words.quizMe, lang)}
            </button>
          </div>

          {drill === "say" && (
            <div className="dh-simple-card space-y-3 p-4 text-sm">
              {sayMatch !== null ? (
                <p className="font-semibold text-[#2fd37a]">Pronunciation match: {sayMatch}%</p>
              ) : (
                <p className="text-[#a8a2a3]">
                  {speech.listening
                    ? "Listening... speak the word clearly."
                    : "Tap Say it above and speak the word aloud."}
                </p>
              )}

              {speech.errorMessage && (
                <div className="flex w-full flex-col gap-3 rounded-[12px] border border-[#ffb454]/40 bg-[#ffb454]/10 p-3.5 text-sm text-[#ffb454]">
                  <p className="leading-relaxed">{speech.errorMessage}</p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void speech.retryPermission()}
                      className="dh-simple-btn dh-simple-btn-surface min-h-[40px] px-3.5 text-xs text-[#f4f1f0]"
                    >
                      <RefreshCw className="size-3.5" aria-hidden="true" />
                      <span>Try again</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrill("type")}
                      className="dh-simple-btn dh-simple-btn-surface min-h-[40px] px-3.5 text-xs text-[#f4f1f0]"
                    >
                      {pickUi(UI_STRINGS.words.typeIt, lang)}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {drill === "type" && (
            <div className="dh-simple-card space-y-1 p-4">
              <p className="text-xs text-[#a8a2a3]">
                Start typing directly on the word above. Mistakes show in red until Backspace.
              </p>
              {typeMatched && (
                <p className="text-xs font-semibold text-[#2fd37a]">Matched &amp; updated FSRS!</p>
              )}
            </div>
          )}

          {drill === "quiz" && quiz && (
            <div className="dh-simple-card space-y-3 p-4">
              <p className="text-base font-bold text-[#f4f1f0]">{quiz.prompt}</p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {quiz.options.map((opt, idx) => {
                  const right = idx === quiz.correctIndex;
                  const picked = quizAnswer?.chosenIdx === idx;
                  const showRight = Boolean(quizAnswer) && right;
                  const showWrong = Boolean(quizAnswer) && picked && !right;
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={Boolean(quizAnswer)}
                      onClick={() => {
                        if (quizAnswer) return;
                        const correctAnswer = quiz.options[quiz.correctIndex] ?? record.word;
                        const feedback = resolvePracticeFeedback({
                          source: "word_detail",
                          itemId: `word-detail-${record.id}`,
                          prompt: quiz.prompt,
                          isCorrect: right,
                          userAnswer: opt,
                          correctAnswer,
                          moduleWhyRight: quiz.explanation,
                          moduleWhyWrong: quiz.whyWrong,
                          isFirstAttempt: true,
                        });
                        setQuizAnswer({
                          chosenIdx: idx,
                          isCorrect: right,
                          userAnswer: opt,
                          feedback,
                        });
                        void upsertWord(rateMyWordWithFsrs(record, right ? "Good" : "Again"));
                        if (!right) {
                          void recordMistake({
                            kind: "word",
                            prompt: quiz.prompt,
                            userAnswer: opt,
                            correctAnswer,
                            whyWrong: feedback.hasModuleWhyWrong ? feedback.whyWrong : null,
                            whyRight: feedback.hasModuleWhyRight ? feedback.whyRight : null,
                            ruleId: null,
                            wordId: record.id,
                            stageId: record.source.stageId,
                            sourceLabel: `Word drill · ${record.word}`,
                          });
                        }
                      }}
                      className={`flex min-h-[48px] items-center justify-between rounded-[12px] border px-3.5 text-left text-sm font-semibold ${
                        showRight
                          ? "dh-correct-anim border-[#2fd37a] bg-[#2fd37a] text-[#072213]"
                          : showWrong
                            ? "dh-wrong-shake border-[#ff5d5d] bg-[#ff5d5d]/15 text-[#ff5d5d]"
                            : "border-[#2b2728] bg-[#0f0d0e] text-[#f4f1f0]"
                      }`}
                    >
                      <span>{opt}</span>
                      {showRight && <Check className="size-4" aria-hidden="true" />}
                      {showWrong && <X className="size-4" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>

              <PracticeFeedbackPanel
                status={quizAnswer ? (quizAnswer.isCorrect ? "correct" : "wrong") : "idle"}
                userAnswer={quizAnswer?.userAnswer ?? null}
                correctAnswer={quiz.options[quiz.correctIndex] ?? record.word}
                whyRight={quizAnswer?.feedback.whyRight ?? null}
                whyWrong={quizAnswer?.feedback.whyWrong ?? null}
                reviewLink={{ to: "/words", label: "Review the rule" }}
                nextLabel="Next"
                onNext={quizAnswer ? () => setQuizAnswer(null) : null}
                showNextButton={Boolean(quizAnswer)}
                idlePrompt="Choose an option to check immediately."
              />
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3">
          {record.examples.slice(0, 3).map((ex, i) => (
            <div
              key={i}
              className="dh-simple-card flex items-center justify-between gap-4 p-5 sm:p-6"
            >
              <TapTranslate
                englishText={ex}
                showArabic={settings.showArabic}
                showDraftArabic={settings.showDraftArabic}
                kind="sentence"
                className="flex-1"
                englishClassName="text-[clamp(18px,1.5vw,26px)] font-bold text-[#f4f1f0]"
              />
              <button
                type="button"
                onClick={() => audioManager.speakText(ex, settings.audioSpeed)}
                aria-label={`Play example ${i + 1}`}
                className="flex size-11 shrink-0 items-center justify-center rounded-full border border-[#2b2728] bg-[#0f0d0e] text-[#2fd37a]"
              >
                <Volume2 className="size-5" aria-hidden="true" />
              </button>
            </div>
          ))}

          <Link
            to="/learn/session/$stageId"
            params={{ stageId: record.source.stageId }}
            className="dh-simple-card flex items-center justify-between gap-4 p-5 hover:border-[#2fd37a] sm:p-6"
          >
            <div>
              <p className="text-base font-bold text-[#f4f1f0]">
                Open story: Stage {record.source.stageId}, Part {record.source.part}
              </p>
              {record.source.sentenceText && (
                <p className="mt-1 text-xs text-[#a8a2a3]">{record.source.sentenceText}</p>
              )}
            </div>
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full border border-[#2b2728] bg-[#0f0d0e] text-[#2fd37a]">
              <Volume2 className="size-5" aria-hidden="true" />
            </span>
          </Link>
        </div>
      </div>

      <SimpleConfirmDialog
        open={confirmRestartOpen}
        title={pickUi(UI_STRINGS.session.restartConfirmTitle, lang)}
        description={pickUi(UI_STRINGS.session.restartSimpleConfirmBody, lang)}
        dir={lang === "ar" ? "rtl" : "ltr"}
        onClose={() => setConfirmRestartOpen(false)}
        actions={[
          {
            label: pickUi(UI_STRINGS.settings.cancel, lang),
            onClick: () => setConfirmRestartOpen(false),
            variant: "surface",
          },
          {
            label: pickUi(UI_STRINGS.session.yesRestart, lang),
            onClick: handleRestartDrill,
            variant: "danger",
          },
        ]}
      />
    </div>
  );
}
