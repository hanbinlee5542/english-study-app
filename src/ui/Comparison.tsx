import { Fragment, useEffect, useRef, useState } from "react";
import { contrastWords, type Diff } from "../domain/grade";
import {
  compareOnDevice,
  readyForComparison,
  sentencePair,
} from "../localComparison";

export function ComparedText({
  text,
  diff,
  side,
  strict,
}: {
  text: string;
  diff?: Diff[];
  side: "from" | "to";
  strict: boolean;
}) {
  const words = diff && contrastWords(text, diff, side, strict);
  if (!words) return text;
  return (
    <>
      {words.map(({ word, highlight }, i) => (
        <Fragment key={i}>
          {i > 0 ? " " : ""}
          {highlight ? <mark className="changed-word">{word}</mark> : word}
        </Fragment>
      ))}
    </>
  );
}

export function LocalComparison({
  reference,
  answer,
}: {
  reference: string;
  answer: string;
}) {
  const [status, setStatus] = useState<
    "hidden" | "ready" | "busy" | "failed" | "done"
  >("hidden");
  const [advice, setAdvice] = useState("");
  const operation = useRef<AbortController | null>(null);
  useEffect(() => {
    let live = true;
    if (sentencePair(reference, answer))
      void readyForComparison().then((ready) => {
        if (live && ready) setStatus("ready");
      });
    return () => {
      live = false;
      operation.current?.abort();
    };
  }, [reference, answer]);
  if (status === "hidden") return null;
  async function compare() {
    if (operation.current) {
      operation.current.abort();
      operation.current = null;
      setStatus("ready");
      return;
    }
    const controller = new AbortController();
    operation.current = controller;
    setStatus("busy");
    const text = await compareOnDevice(reference, answer, controller.signal);
    if (controller.signal.aborted) return;
    operation.current = null;
    setAdvice(
      text ?? "지금은 기기에서 비교할 수 없어요. 예문과 직접 비교해 보세요.",
    );
    setStatus(text ? "done" : "failed");
  }
  return (
    <div className="on-device">
      <div role="status">
        {status === "busy" ? (
          "이 기기에서 문장을 비교하고 있어요."
        ) : status === "done" || status === "failed" ? (
          <>
            {status === "done" && <b>기기 AI의 의견</b>}
            {advice}
          </>
        ) : null}
      </div>
      {status !== "done" && (
        <button type="button" className="text-action accent" onClick={compare}>
          {status === "busy"
            ? "비교 취소"
            : status === "failed"
              ? "다시 비교"
              : "이 기기의 AI로 비교"}
        </button>
      )}
    </div>
  );
}
