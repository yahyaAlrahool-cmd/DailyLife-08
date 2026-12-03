import { useEffect, useMemo, useRef, useState } from "react";
import { Mic, MicOff, RefreshCw } from "lucide-react";
import type { StoryPart } from "@/lib/simple/schemas";
import { formatMmSs } from "@/lib/simple/session-timer";
import { useSpeechRecognition } from "@/lib/simple/useSpeechRecognition";
import { useRegisterSessionFooter } from "@/components/simple/SessionWorkspaceContext";
import { StageColumns } from "@/components/simple/stage/StageColumns";

const TARGET_SPEAKING_SEC = 300;
const RING_RADIUS = 72;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

interface StageStep8FreeSpeakingProps {
  story: StoryPart;
  targetWords: readonly string[];
  initialTranscript: string;
  initialElapsedSec: number;
  sessionPaused?: boolean;
  onDraftProgress?: (transcript: string, elapsedSec: number) => void;
  onBackStep?: () => void;
  onFinishSpeaking: (transcript: string, elapsedSec: number) => void;
}

export function StageStep8FreeSpeaking({
  story,
  targetWords,
  initialTranscript,
  initialElapsedSec,
  sessionPaused = false,
  onDraftProgress,
  onBackStep,
  onFinishSpeaking,
}: StageStep8FreeSpeakingProps) {
  const [elapsedSec, setElapsedSec] = useState(
    Math.min(TARGET_SPEAKING_SEC, Math.max(0, initialElapsedSec)),
  );
  const [selfPacedActive, setSelfPacedActive] = useState(false);
  const [showTextFallback, setShowTextFallback] = useState(false);
  const autoSubmittedRef = useRef(false);

  const speech = useSpeechRecognition({
    continuous: true,
    interimResults: true,
    lang: "en-US",
    initialTranscript,
    paused: sessionPaused,
    onFinalSegment: (_seg, fullTranscript) => {
      onDraftProgress?.(fullTranscript, elapsedSec);
    },
  });

  useEffect(() => {
    if (speech.shouldFallbackToText) {
      setShowTextFallback(true);
    }
  }, [speech.shouldFallbackToText]);

  const speakingActive = (speech.listening || selfPacedActive) && !sessionPaused;
  const stopSpeech = speech.stop;

  const focusWords = useMemo(
    () =>
      (targetWords.length > 0 ? targetWords : story.sentences.flatMap((s) => s.newWords)).slice(
        0,
        6,
      ),
    [targetWords, story.sentences],
  );

  useEffect(() => {
    if (!speakingActive) return;
    const id = setInterval(() => {
      setElapsedSec((prev) => {
        if (prev + 1 >= TARGET_SPEAKING_SEC) {
          stopSpeech();
          setSelfPacedActive(false);
          return TARGET_SPEAKING_SEC;
        }
        return prev + 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [speakingActive, stopSpeech]);

  useEffect(() => {
    if (elapsedSec >= TARGET_SPEAKING_SEC && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true;
      onFinishSpeaking(speech.displayTranscript, elapsedSec);
    }
  }, [elapsedSec, speech.displayTranscript, onFinishSpeaking]);

  useEffect(() => {
    if (sessionPaused && selfPacedActive) {
      setSelfPacedActive(false);
    }
  }, [sessionPaused, selfPacedActive]);

  const toggleMic = () => {
    if (speakingActive) {
      speech.stop();
      setSelfPacedActive(false);
      onDraftProgress?.(speech.displayTranscript, elapsedSec);
      return;
    }

    if (!speech.supported) {
      setShowTextFallback(true);
      setSelfPacedActive(true);
      return;
    }

    void speech.start({ continuous: true }).then((ok) => {
      if (!ok) {
        setShowTextFallback(true);
      }
    });
  };

  useRegisterSessionFooter(
    {
      backLabel: "Back",
      onBack: () => {
        speech.stop();
        setSelfPacedActive(false);
        onBackStep?.();
      },
      backDisabled: !onBackStep,
      primaryLabel: "Finish speaking & view analysis",
      onPrimary: () => {
        speech.stop();
        setSelfPacedActive(false);
        onFinishSpeaking(speech.displayTranscript, Math.max(elapsedSec, 15));
      },
      typingInProgress: showTextFallback && speech.transcript.length > 0,
      centerStat: formatMmSs(elapsedSec),
    },
    [
      speech.displayTranscript,
      speech.transcript,
      elapsedSec,
      showTextFallback,
      onBackStep,
      onFinishSpeaking,
    ],
  );

  const ratio = Math.min(1, elapsedSec / TARGET_SPEAKING_SEC);
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - ratio);

  const wordChecklist = (
    <div className="dh-simple-card flex flex-col gap-3 p-5">
      <p className="text-base font-bold text-[#f4f1f0]">New words ({focusWords.length})</p>
      <div className="flex flex-col gap-2">
        {focusWords.map((w) => {
          const used = new RegExp(`\\b${w.toLowerCase()}\\b`, "i").test(speech.displayTranscript);
          return (
            <div
              key={w}
              className={`flex items-center rounded-[12px] border px-4 py-2.5 text-sm font-bold ${
                used
                  ? "border-[#2fd37a] bg-[#2fd37a] text-[#072213]"
                  : "border-[#2b2728] bg-[#0f0d0e] text-[#f4f1f0]"
              }`}
            >
              {w}
            </div>
          );
        })}
      </div>
    </div>
  );

  const speakingMain = (
    <div className="dh-fade-up flex h-full min-h-0 flex-col items-center justify-center gap-4 pb-[6vh] text-center">
      <p className="max-w-xl text-base font-semibold text-[#f4f1f0] sm:text-xl">
        {story.speakingPrompt}
      </p>

      <div className="relative flex size-[168px] shrink-0 items-center justify-center">
        <svg className="size-full -rotate-90" viewBox="0 0 164 164" aria-hidden="true">
          <circle cx="82" cy="82" r={RING_RADIUS} fill="none" stroke="#231f21" strokeWidth="6" />
          <circle
            cx="82"
            cy="82"
            r={RING_RADIUS}
            fill="none"
            stroke="#2fd37a"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={strokeDashoffset}
            className="dh-ring-stroke"
          />
        </svg>

        <button
          type="button"
          onClick={toggleMic}
          aria-pressed={speakingActive}
          aria-label={speakingActive ? "Pause microphone" : "Start speaking"}
          className={`absolute flex size-[122px] items-center justify-center rounded-full bg-[#2fd37a] text-[#072213] shadow-xl transition-transform hover:scale-[1.02] ${
            speakingActive ? "dh-mic-pulse" : ""
          }`}
        >
          {speakingActive ? (
            <Mic className="size-10" aria-hidden="true" />
          ) : (
            <MicOff className="size-10 opacity-80" aria-hidden="true" />
          )}
        </button>
      </div>

      <div className="space-y-1">
        <p className="dh-simple-tabular text-3xl font-extrabold text-[#f4f1f0]">
          {formatMmSs(elapsedSec)}
        </p>
        <p className="text-xs text-[#a8a2a3]">
          Tap the circle to pause. It stops by itself at 5:00.
        </p>
      </div>

      {speech.errorMessage && (
        <div className="dh-simple-card flex w-full max-w-xl flex-col gap-3 border-[#ffb454]/40 p-4 text-left text-sm text-[#ffb454]">
          <p className="leading-relaxed">{speech.errorMessage}</p>
          <div className="flex flex-wrap gap-2">
            {speech.supported && (
              <button
                type="button"
                onClick={() => void speech.retryPermission()}
                className="dh-simple-btn dh-simple-btn-surface min-h-[40px] px-4 text-xs text-[#f4f1f0]"
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                <span>Try again</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowTextFallback(true)}
              className="dh-simple-btn dh-simple-btn-surface min-h-[40px] px-4 text-xs text-[#f4f1f0]"
            >
              Type instead
            </button>
          </div>
        </div>
      )}

      {showTextFallback ? (
        <div className="w-full max-w-xl space-y-2">
          <textarea
            rows={3}
            value={speech.transcript}
            onChange={(e) => {
              speech.setTranscript(e.target.value);
              onDraftProgress?.(e.target.value, elapsedSec);
            }}
            placeholder="Speak aloud and jot or paste what you said here..."
            className="h-[104px] w-full resize-none rounded-[14px] border border-[#2b2728] bg-[#1b1819] p-3.5 text-sm text-[#f4f1f0] focus:border-[#2fd37a] focus:outline-none"
          />
          {speech.supported && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowTextFallback(false)}
                className="text-xs font-semibold text-[#a8a2a3] underline"
              >
                Use live microphone transcript
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="dh-simple-card flex min-h-[56px] w-full max-w-xl items-center justify-between gap-3 px-4 py-3 text-left text-sm text-[#f4f1f0]">
          <span className={speech.displayTranscript ? "text-[#f4f1f0]" : "text-[#5d5658]"}>
            {speech.displayTranscript || "Your live speech transcript appears here..."}
          </span>
          <button
            type="button"
            onClick={() => setShowTextFallback(true)}
            className="shrink-0 text-xs font-semibold text-[#a8a2a3] underline"
          >
            Type instead
          </button>
        </div>
      )}
    </div>
  );

  return <StageColumns layout="aside" main={speakingMain} side={wordChecklist} />;
}
