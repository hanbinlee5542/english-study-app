import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { gaps, propose, exampleKey, topics } from "../scripts/drafts";
import { reviewedBatches } from "../scripts/review";

const entry = { topic: "건강", level: 3, grade: 0 };
const group = JSON.parse(
  readFileSync("content/reviewed/01-short.json", "utf8"),
);
const item = group.items[0];
const review = (source: unknown[], used: string[] = []) =>
  reviewedBatches(source, topics, new Set(used.map(exampleKey)), exampleKey);

it("C02 counts gaps independently for topic, length and vocabulary grade", () => {
  const rows = Array.from({ length: 10 }, (_, i) => ({
    ...entry,
    en: "Sentence " + i,
  }));
  expect(gaps(rows.slice(0, 9))).toContainEqual({
    ...entry,
    count: 9,
    missing: 1,
  });
  expect(gaps(rows)).not.toContainEqual(expect.objectContaining(entry));
  expect(gaps(rows)).toContainEqual({
    ...entry,
    grade: 1,
    count: 0,
    missing: 10,
  });
});
it("C02 restricts local draft sampling to public topical text, ignoring reserved answers", () => {
  const rows = [
    "I like red apples.",
    "They like green pears.",
    "I love green grapes.",
    "They love red cherries.",
  ].map((en) => ({ ...entry, en }));
  const other = { ...entry, topic: "기술", en: "I like new phones." };
  const drafts = propose([...rows, other], [], entry);
  expect(drafts.length).toBeGreaterThan(0);
  expect(propose(rows, [], entry)).toEqual(drafts);
  for (const text of drafts) {
    expect(rows.map((r) => r.en)).not.toContain(text);
    expect(text).not.toContain("phones");
  }
  expect(propose(rows, drafts, entry)).toEqual([]);
  expect(propose(rows, [], { ...entry, topic: "감정" })).toEqual([]);
});
it("C02 accepts only a separate, complete, reviewed group", () => {
  expect(review([group]).items[0]).toMatchObject({
    ...item,
    id: "lesson:" + item.id,
  });
  for (const status of ["draft", "rejected", undefined])
    expect(() => review([{ ...group, status }])).toThrow();
  for (const key of Object.keys(group.review))
    expect(() =>
      review([{ ...group, review: { ...group.review, [key]: false } }]),
    ).toThrow();
  for (const patch of [
    { ko: "" },
    { en: " " },
    { alt: [""] },
    { tip: "" },
    { topic: "알수없음" },
    { level: 8 },
    { privateMemo: "secret" },
  ]) {
    expect(() =>
      review([{ ...group, items: [{ ...item, ...patch }] }]),
    ).toThrow();
  }
  expect(() => review([group, group])).toThrow();
  expect(() => review([group], [item.en.toUpperCase()])).toThrow();
  expect(() =>
    review(
      [group],
      [group.items.find((i: { alt?: string[] }) => i.alt?.length).alt[0]],
    ),
  ).toThrow();
});
