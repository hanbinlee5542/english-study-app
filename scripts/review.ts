import { z } from "zod";

const korean = z
  .string()
  .trim()
  .min(2)
  .max(600)
  .regex(/[가-힣]/)
  .refine((s) => !/[\t\r\n{}|~]/.test(s));
const english = z
  .string()
  .trim()
  .min(4)
  .max(600)
  .regex(/^[A-Z][\p{Script=Latin}\p{M}0-9 .,!?'"“”‘’$%():&\-–—/]+[.!?]$/u)
  .refine((s) => !s.includes("  ") && /[a-z]/.test(s) && s.includes(" "));
const entry = z.strictObject({
  id: z.string().regex(/^[a-z][a-z0-9-]{2,80}$/),
  topic: korean,
  level: z.int().min(3).max(8),
  grade: z.int().min(0).max(6),
  en: english,
  ko: korean,
  grammar: korean,
  tip: korean,
  alt: z.array(english).max(8).optional(),
  chunks: z
    .array(z.tuple([z.string().trim().min(1), korean]))
    .min(3)
    .max(12)
    .optional(),
});
const publication = z.strictObject({
  status: z.literal("approved"),
  source: z.enum(["dayling-ngram-v1", "dayling-ngram-v2", "dayling-original"]),
  version: z.string().regex(/^\d{4}\.\d+\.\d+$/),
  review: z.strictObject({
    duplicate: z.literal(true),
    grammar: z.literal(true),
    translation: z.literal(true),
    answers: z.literal(true),
  }),
  items: z.array(entry).min(1),
});

// Only explicit approvals enter the pack. Reject the entire change on any validation failure.
export function reviewedBatches(
  data: unknown[],
  subjects: string[],
  reserved: Set<string>,
  normalize: (s: string) => string,
) {
  const batches = data.map((batch) => publication.parse(batch));
  const ids = new Set<string>();
  const answers = new Set<string>();
  const sources = batches.map((b) => ({
    source: b.source,
    version: b.version,
    review: b.review,
    status: b.status,
    items: b.items.map((i) => "lesson:" + i.id),
  }));
  const items = batches.flatMap((b) =>
    b.items.map((item) => {
      if (ids.has(item.id) || !subjects.includes(item.topic))
        throw Error("Duplicate ID or unknown subject " + item.id);
      ids.add(item.id);
      for (const sentence of [item.en, ...(item.alt ?? [])]) {
        const key = normalize(sentence);
        if (!key || reserved.has(key) || answers.has(key))
          throw Error("Duplicate example or alternative " + sentence);
        answers.add(key);
      }
      if (
        (item.level >= 7 && !item.chunks) ||
        (item.chunks && item.chunks.map(([en]) => en).join(" ") !== item.en)
      )
        throw Error("Check phrase boundaries " + item.id);
      if (
        item.en.split(" ").length <
        (item.level === 8 ? 18 : item.level === 7 ? 12 : 2)
      )
        throw Error("Sentence too short for level " + item.id);
      return {
        ...item,
        id: "lesson:" + item.id,
        ...(item.chunks
          ? { literal: item.chunks.map(([, ko]) => ko).join(" / ") }
          : {}),
      };
    }),
  );
  return { sources, items };
}
