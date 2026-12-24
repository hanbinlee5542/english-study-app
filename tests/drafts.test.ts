import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  gaps,
  propose,
  proposeWithSources,
  exampleKey,
  topics,
} from "../scripts/drafts";
import { reviewedBatches, reviewedEditions } from "../scripts/review";

const entry = { topic: "건강", level: 3, grade: 0 };
const group = JSON.parse(
  readFileSync("content/reviewed/01-short.json", "utf8"),
);
const item = group.items[0];
const review = (source: unknown[], used: string[] = []) =>
  reviewedBatches(source, topics, new Set(used.map(exampleKey)), exampleKey);

it("C02 keeps published wording and validates each release of a lesson", () => {
  const patch = { id: item.id, ko: "첫 번째 교정문입니다." };
  const edit = (changes: unknown) =>
    reviewedEditions([group], topics, new Set(), exampleKey, changes);
  const source = item.ko;
  const { items, previous } = edit([[patch], [{ ...patch, ko: "두 번째 교정문입니다." }]]);
  expect(items[0].ko).toBe("두 번째 교정문입니다.");
  expect(previous["lesson:" + item.id].map((entry) => entry.ko)).toEqual([source, patch.ko]);
  expect(item.ko).toBe(source);
  for (const invalid of [
    [[patch, patch]],
    [[{ ...patch, id: "missing-entry" }]],
    [[{ ...patch, ko: "English" }]],
    [[{ ...patch, en: group.items[1].en }]],
    [[{ ...patch, level: 8 }]],
    [[patch], [patch]],
  ]) expect(() => edit(invalid)).toThrow();
});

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
it("C02 joins one conjugated verb to an intact continuation, with traceable sources", () => {
  const rows = [
    "I saw a bird.",
    "Did you see those clouds?",
    "We see her friends.",
    "Did you see my umbrella?",
    "I saw rain yesterday.",
    "Leaves fall in autumn.",
    "I left the house.",
    "He left his room.",
    "We left after breakfast.",
    "She is a teacher.",
    "I am a student.",
  ].map((en) => ({ ...entry, en }));
  const config = {
    ...entry,
    limit: 90,
    verbs: [
      ["see", "sees", "saw", "seen", "seeing"],
      ["leave", "leaves", "left", "leaving"],
    ],
  };
  const drafts = proposeWithSources(rows, [], config);
  expect(proposeWithSources(rows.slice(0, 2), [], config)).toContainEqual({
    en: "I saw those clouds.",
    action: "see",
    prefix: "I saw",
    ending: "those clouds",
    sources: ["I saw a bird.", "Did you see those clouds?"],
  });
  expect(drafts.length).toBeGreaterThan(1);
  for (const row of drafts) {
    const [a, b] = row.sources;
    expect(a.startsWith(row.prefix + " ")).toBe(true);
    expect(b.slice(0, -1).endsWith(" " + row.ending)).toBe(true);
    expect(row.en).toBe(row.prefix + " " + row.ending + a.at(-1));
    expect(row.en).not.toMatch(
      /left fall|my umbrella|his room|rain yesterday|a teacher|a student/,
    );
  }
  expect(new Set(drafts.map((d) => d.action + " " + d.ending)).size).toBe(
    drafts.length,
  );
  expect(proposeWithSources(rows, [], config)).toEqual(drafts);
  expect(propose(rows, [], { ...config, limit: 1 })).toEqual([drafts[0].en]);
  expect(propose(rows, [], { ...config, grade: 5 })).toEqual([]);
  expect(() => propose(rows, [], { ...config, seed: NaN })).toThrow();
});
it("C02 rejects time, subject, missing object and one-word-function collisions", () => {
  const config = {
    ...entry,
    level: 4,
    verbs: [
      ["go", "goes", "gone", "went"],
      ["wear", "wears", "wore", "worn"],
    ],
  };
  const rows = [
    "Do you go to the gym?",
    "I'll go swimming again soon.",
    "I went for a walk yesterday.",
    "She wears her new coat.",
    "I wore my jacket.",
    "What did you wear to school?",
    "We stayed in the park.",
    "I worked in the morning.",
  ].map((en) => ({ ...entry, en }));
  for (const draft of propose(rows, [], config)) {
    expect(draft).not.toMatch(
      /again soon|yesterday|my jacket|her new coat|wear to school|morning|in the park/,
    );
  }
  expect(propose(rows, [], config)).toContain("I went to the gym.");
});
