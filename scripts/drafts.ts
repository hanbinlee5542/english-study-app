// Statistical text generator for the content editor only. All training text is public.
// The approved learner library is the only input. No storage or networking in this module.
type Example = { en: string; topic: string; grade: number; level: number };
export const topics = [
  "일상",
  "음식",
  "여행",
  "취미",
  "학교",
  "직장",
  "감정",
  "쇼핑",
  "건강",
  "자연",
  "사회",
  "기술",
];
export const grades = ["Pre-A1", "A1", "A2", "B1", "B2", "C1", "C2"];
export const limits: Record<number, [number, number]> = {
  3: [3, 5],
  4: [5, 8],
  5: [6, 11],
  6: [8, 15],
  7: [12, 20],
  8: [18, 36],
};
export const exampleKey = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^a-z0-9é]/g, "");

export function gaps(items: Example[], target = 10) {
  const counts = new Map<string, number>();
  for (const { level, topic, grade } of items) {
    const id = [level, topic, grade].join("|");
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return topics
    .flatMap((topic) =>
      Object.keys(limits).flatMap((n) =>
        grades.flatMap((_, grade) => {
          const id = [n, topic, grade].join("|");
          const count = counts.get(id) ?? 0;
          return count < target
            ? [
                {
                  topic,
                  level: Number(n),
                  grade,
                  count,
                  missing: target - count,
                },
              ]
            : [];
        }),
      ),
    )
    .sort(
      (a, b) => a.missing - b.missing || a.level - b.level || a.grade - b.grade,
    );
}

function randomSource(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

type Request = {
  level: number;
  topic: string;
  grade: number;
  seed?: number;
  limit?: number;
  verbs?: string[][];
};
export type Suggestion = {
  en: string;
  action: string;
  prefix: string;
  ending: string;
  sources: [string, string];
};

const people = /^(i|you|we|they|he|she)$/;
const subject = /^(i|you|we|they|he|she)(?:'ll|'d|'ve|'re|'m|'s)?$/;
const modals =
  /^(can|could|may|might|will|would|should|must|can't|couldn't|won't|shouldn't|wouldn't)$/;
const questions =
  /^(do|does|did|can|could|should|will|would|may|have|has|are|is)$/;
const auxiliaries =
  /^(do|don't|did|didn't|does|doesn't|am|is|are|was|were|have|has|had|haven't|hasn't|hadn't|been|not|never|often|sometimes|always|usually|already|just|still|really|also|please)$/;
const intent =
  /^(want|wants|wanted|plan|plans|planned|hope|hopes|hoped|need|needs|needed|try|tries|tried|like|love|decided|forgot|remember|remembered|going|able|about)$/;
const personal =
  /\b(my|mine|me|myself|our|ours|us|ourselves|you|your|yours|yourself|yourselves|he|him|his|himself|she|her|hers|herself|they|them|their|theirs|themselves|we|i)\b/i;
const timed =
  /\b(now|today|tonight|tomorrow|yesterday|ago|already|last|next|every|always|usually|recently|soon|since|later|earlier|before|after|while|when|until|here|again|on (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/i;

// Index complete sentence continuations at a single shared action. Inflections
// stay with the original subject and tense. Never splice at "the" or "in a".
function actionIndex(verbs: string[][]) {
  const index = new Map<string, string>();
  const ambiguous = new Set<string>();
  for (const row of [
    ...verbs,
    ["like", "likes", "liked", "liking"],
    ["love", "loves", "loved", "loving"],
  ]) {
    const lemma = row[0];
    if (!lemma || /^(be|do|have|get|set|run|back|stick|work)$/.test(lemma))
      continue;
    for (const form of row) {
      if (!/^[a-z-]+$/.test(form)) continue;
      if (index.has(form) && index.get(form) !== lemma) ambiguous.add(form);
      index.set(form, lemma);
    }
  }
  for (const form of ambiguous) index.delete(form);
  return index;
}

type Frame = {
  line: string;
  head: string;
  body: string;
  person: string;
  action: string;
  grade: number;
  form: string;
};

// Only ordinary subject/predicate, request and yes/no question frames are
// interchangeable. Skip inversions, missing objects and reported speech.
function frame(e: Example, verbs: Map<string, string>): Frame | undefined {
  const line = e.en.trim().replaceAll("’", "'");
  if (!/^[A-Z][^.!?]{3,}[.?!]$/.test(line)) return;
  const words = line.split(/\s+/);
  const lower = words.map((w) => w.toLowerCase());
  let i = 0;
  let person = "you";
  if (line.endsWith("?")) {
    if (!questions.test(lower[0]) || !people.test(lower[1])) return;
    person = lower[1];
    i = 2;
  } else if (subject.test(lower[0])) {
    person = lower[0].split("'")[0];
    i = 1;
  } else if (lower[0] === "let's") {
    person = "we";
    i = 1;
  } else if (lower[0] === "please" || lower[0] === "don't") i = 1;
  else if (!verbs.has(lower[0]) || /ing$/.test(lower[0])) return;
  while (
    i < words.length - 1 &&
    (auxiliaries.test(lower[i]) || modals.test(lower[i]))
  )
    i++;
  if (intent.test(lower[i]) && lower[i + 1] === "to") i += 2;
  const form = lower[i];
  const action = verbs.get(form);
  if (!action || i >= words.length - 1 || (i === 0 && action !== form)) return;
  if (/^(is|are|were|was|am|can|could|has|have|had|will)$/.test(lower[i + 1]))
    return;
  const head = words.slice(0, i + 1).join(" ");
  const body = words
    .slice(i + 1)
    .join(" ")
    .slice(0, -1);
  if (
    !body ||
    /^[,;:]|^(?:and|or|because|if|although|though|but|so|unless|otherwise)\b/i.test(
      body,
    )
  )
    return;
  return { line, head, body, person, action, grade: e.grade, form };
}

function combine(start: Frame, end: Frame, level: number) {
  if (start.head === end.head || start.body === end.body) return;
  if (start.person !== end.person && personal.test(end.body)) return;
  const tense = (head: string) =>
    head.toLowerCase().replace(/^(i|we|you|they|he|she) /, "");
  if (tense(start.head) !== tense(end.head) && timed.test(end.body)) return;
  if (/\b(because|if|that|so)\b/i.test(end.body) && start.form !== end.form)
    return;
  if (
    /\b(?:like|want|need|love|try) to\b/i.test(start.head) &&
    /^to\b/.test(end.body)
  )
    return;
  if (
    /\b(and|but|or|so|then)\b/i.test(end.body) &&
    (start.person !== end.person || start.form !== end.form)
  )
    return;
  const en = start.head + " " + end.body + start.line.at(-1);
  const [min, max] = limits[level];
  const length = en.split(/\s+/).length;
  if (length < min || length > max) return;
  if (
    level >= 6 &&
    !/\b(because|if|when|and|but|so|that|until|while|though|since|unless|after|before|who|which|once|whether|as)\b/i.test(
      end.body,
    )
  )
    return;
  if (/^let's .*(?:with me|for me)\b/i.test(en)) return;
  return en;
}

// Estimate frequency of the phrases on each side of an action. Give extra
// weight to same-grade continuations and vary the sample reproducibly.
export function proposeWithSources(
  examples: Example[],
  exclude: string[],
  { level, topic, grade, seed = 1, limit = 24, verbs = [] }: Request,
): Suggestion[] {
  if (
    !limits[level] ||
    !topics.includes(topic) ||
    !grades[grade] ||
    !Number.isInteger(seed) ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100
  )
    throw Error("Invalid topic, level, grade, seed or count");
  const taken = new Set([
    ...examples.map((e) => exampleKey(e.en)),
    ...exclude.map(exampleKey),
  ]);
  const random = randomSource(seed);
  const index = actionIndex(verbs);
  const groups = new Map<string, Frame[]>();
  const unique = new Set<string>();
  const counts = new Map<string, number>();
  for (const row of examples) {
    if (row.topic !== topic || row.level > level + 1 || row.grade > grade + 1)
      continue;
    const value = frame(row, index);
    if (!value || unique.has(value.line)) continue;
    unique.add(value.line);
    const rows = groups.get(value.action) ?? [];
    rows.push(value);
    groups.set(value.action, rows);
    for (const key of [value.head, value.action + " " + value.body])
      counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const results: { suggestion: Suggestion; score: number }[] = [];
  for (const rows of groups.values()) {
    if (rows.length < 2) continue;
    const candidates = rows.filter((row) => row.grade === grade);
    if (!candidates.length) continue;
    for (const end of candidates) {
      // Bound work even if a new pack contains thousands of one action.
      const offset = Math.floor(random() * rows.length);
      const size = Math.min(rows.length, 48);
      for (let i = 0; i < size; i++) {
        const start = rows[(offset + i) % rows.length];
        const en = combine(start, end, level);
        if (!en) continue;
        const key = exampleKey(en);
        if (taken.has(key)) continue;
        taken.add(key);
        const score =
          Math.log1p(counts.get(start.head)!) * 0.2 +
          Math.log1p(counts.get(end.action + " " + end.body)!) * 0.15 +
          Number(start.grade === grade) * 0.5 +
          Number(start.line.at(-1) !== end.line.at(-1)) * 0.5 +
          Number(start.form !== end.form) * 0.4 +
          random();
        results.push({
          suggestion: {
            en,
            action: start.action,
            prefix: start.head,
            ending: end.body,
            sources: [start.line, end.line],
          },
          score,
        });
      }
    }
  }
  // Do not flood editors with the same sentence after a pronoun change.
  const chosen: Suggestion[] = [];
  const used = new Set<string>();
  const buckets = new Map<string, Suggestion[]>();
  for (const { suggestion } of results.sort((a, b) => b.score - a.score)) {
    const key = suggestion.action + " " + suggestion.ending;
    if (used.has(key)) continue;
    used.add(key);
    const bucket = buckets.get(suggestion.action) ?? [];
    bucket.push(suggestion);
    buckets.set(suggestion.action, bucket);
  }
  while (buckets.size) {
    for (const [action, bucket] of buckets) {
      chosen.push(bucket.shift()!);
      if (!bucket.length) buckets.delete(action);
      if (chosen.length === limit) return chosen;
    }
  }
  return chosen;
}

export function propose(
  examples: Example[],
  exclude: string[],
  request: Request,
) {
  return proposeWithSources(examples, exclude, request).map(
    (draft) => draft.en,
  );
}
