import { afterEach, describe, expect, it, vi } from "vitest";
import {
  compareOnDevice,
  readyForComparison,
  sentencePair,
} from "../src/localComparison";
import { closestExample, contrastWords } from "../src/domain/grade";

const reference = "I like coffee.";
const answer = "I enjoy coffee.";
const start = () =>
  compareOnDevice(reference, answer, new AbortController().signal);

function fixture() {
  const prompt = vi.fn(
    async (_: string, _opts: { signal: AbortSignal }) => '"paraphrase"',
  );
  const destroy = vi.fn();
  const create = vi.fn(async () => ({ prompt, destroy }));
  const availability = vi.fn(async () => "available");
  vi.stubGlobal("isSecureContext", true);
  vi.stubGlobal("LanguageModel", { availability, create });
  return { prompt, destroy, create, availability };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("F02 offline sentence comparison", () => {
  it("uses a close accepted translation, marking only changed words in unmodified text", () => {
    const input = "I'm fond of tea.";
    const { diff, example } = closestExample(input, [
      "I like coffee.",
      "I am fond of coffee.",
    ]);
    expect(example).toBe("I am fond of coffee.");
    expect(contrastWords(input, diff, "from")).toEqual([
      { word: "I'm", highlight: false },
      { word: "fond", highlight: false },
      { word: "of", highlight: false },
      { word: "tea.", highlight: true },
    ]);
    expect(
      contrastWords(example, diff, "to")?.filter((x) => x.highlight),
    ).toEqual([{ word: "coffee.", highlight: true }]);
    expect(
      contrastWords("Tea!", closestExample("Tea!", [reference]).diff, "from"),
    ).toBeUndefined();
  });

  it("accepts only bounded sentence pairs in Latin script", () => {
    expect(sentencePair("Where’s the café?", "Where is the cafe?")).toBe(true);
    for (const s of [
      "아직 영어를 몰라요",
      "a@b.com mail",
      "3 2 vs",
      "unclear",
      "a ".repeat(310),
    ]) {
      expect(sentencePair(reference, s)).toBe(false);
    }
  });

  it("never creates a session for unavailable models, insecure contexts or lost availability", async () => {
    const { availability, create } = fixture();
    expect(await readyForComparison()).toBe(true);
    for (const status of [
      "downloadable",
      "downloading",
      "unavailable",
      "unexpected",
    ]) {
      availability.mockResolvedValue(status);
      expect(await readyForComparison()).toBe(false);
      expect(await start()).toBeNull();
    }
    availability.mockRejectedValue(new Error("disabled by policy"));
    expect(await readyForComparison()).toBe(false);
    expect(await start()).toBeNull();
    availability.mockResolvedValue("available");
    vi.stubGlobal("isSecureContext", false);
    expect(await readyForComparison()).toBe(false);
    expect(await start()).toBeNull();
    expect(create).not.toHaveBeenCalled();
  });

  it("keeps only the pair in the request and accepts only a fixed local hint", async () => {
    const { prompt, destroy, create } = fixture();
    expect(await readyForComparison()).toBe(true);
    expect(create).not.toHaveBeenCalled();
    expect(await start()).toContain("핵심 뜻");
    expect(JSON.parse(prompt.mock.calls[0][0])).toEqual({ reference, answer });
    expect(prompt.mock.calls[0][1]).toMatchObject({
      responseConstraint: {
        type: "string",
        enum: expect.arrayContaining(["unsure", "event", "time"]),
      },
    });
    for (const invalid of [
      "<i>wrong</i>",
      '"constructor"',
      '{"label":"time"}',
      "null",
      '"time" ' + " ".repeat(64),
    ]) {
      prompt.mockResolvedValue(invalid);
      expect(await start()).toContain("판단하기 어려워요");
    }
    prompt.mockRejectedValue(new Error("model stopped"));
    expect(await start()).toBeNull();
    expect(destroy).toHaveBeenCalledTimes(7);
  });

  it("aborts even when availability or a prompt never settles", async () => {
    vi.useFakeTimers();
    const { availability, prompt, destroy } = fixture();
    availability.mockReturnValueOnce(new Promise(() => {}));
    const ready = readyForComparison();
    await vi.advanceTimersByTimeAsync(1900);
    expect(await ready).toBe(false);
    prompt.mockReturnValue(new Promise(() => {}));
    const pending = start();
    await vi.advanceTimersByTimeAsync(12010);
    expect(await pending).toBeNull();
    expect(prompt.mock.calls[0][1].signal.aborted).toBe(true);
    expect(destroy).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("releases even a session that opens after leaving the question", async () => {
    const { prompt, destroy, create } = fixture();
    const stop = new AbortController();
    let finish!: () => void;
    create.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ prompt, destroy });
        }),
    );
    const pending = compareOnDevice(reference, answer, stop.signal);
    await vi.waitFor(() => expect(create).toHaveBeenCalledOnce());
    stop.abort();
    expect(await pending).toBeNull();
    finish();
    await vi.waitFor(() => expect(destroy).toHaveBeenCalledOnce());
    expect(prompt).not.toHaveBeenCalled();
  });
});
