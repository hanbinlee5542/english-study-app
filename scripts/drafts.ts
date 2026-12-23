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

// Learn counts of next words after one or two tokens. Use topic-specific transitions
// where possible. Sampling less frequent transitions helps avoid template copies.
export function propose(
  examples: Example[],
  exclude: string[],
  {
    level,
    topic,
    grade,
    seed = 1,
    limit = 24,
  }: {
    level: number;
    topic: string;
    grade: number;
    seed?: number;
    limit?: number;
  },
) {
  if (
    !limits[level] ||
    !topics.includes(topic) ||
    !grades[grade] ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100
  )
    throw Error("Invalid topic, level, grade or count");
  const [min, max] = limits[level];
  const taken = new Set([
    ...examples.map((e) => exampleKey(e.en)),
    ...exclude.map(exampleKey),
  ]);
  const random = randomSource(seed);
  const next = new Map<string, Map<string, number>>();
  const starts = new Set<string>();
  const endings = new Map<string, Set<string>>();
  const core = new Set<string>();
  const background = new Set<string>();
  const corpus = new Set<string>();
  const phrases = new Set<string>();
  for (const e of examples) {
    if (
      e.topic !== topic ||
      e.grade > Math.min(grade + 1, 6) ||
      e.level > level + 1
    )
      continue;
    const line = e.en.trim().replaceAll("’", "'");
    if (
      !/^[A-Z][^?!]{2,}[.?!]$/.test(line) ||
      corpus.has(line) ||
      /[.?!] /.test(line)
    )
      continue;
    corpus.add(line);
    const tokens = line.split(/\s+/);
    if (tokens.length > max + 4) continue;
    const initial = tokens.slice(0, 2).join(" ");
    starts.add(initial);
    const stops = endings.get(initial) ?? new Set<string>();
    stops.add(line.at(-1)!);
    endings.set(initial, stops);
    for (const token of tokens)
      (e.grade === grade ? core : background).add(exampleKey(token));
    for (let i = 1; i < tokens.length; i++) {
      const token = tokens[i];
      for (const size of [1, 2]) {
        if (size > i) continue;
        const history = tokens
          .slice(i - size, i)
          .join(" ")
          .toLowerCase();
        const choices = next.get(history) ?? new Map();
        choices.set(token, (choices.get(token) ?? 0) + 1);
        next.set(history, choices);
      }
      if (e.grade === grade)
        phrases.add([tokens[i - 1], token].join(" ").toLowerCase());
    }
  }
  const first = [...starts];
  const results: { en: string; score: number }[] = [];
  if (!first.length) return [];
  const options = new Map<string, Array<[string, number]>>();
  for (const [context, counts] of next) {
    let total = 0;
    const weighted: [string, number][] = [];
    for (const [word, count] of counts)
      weighted.push([word, (total += Math.sqrt(count))]);
    options.set(context, weighted);
  }
  for (
    let n = 0;
    n < Math.max(3000, limit * 180) && results.length < limit * 10;
    n++
  ) {
    const initial = first[Math.floor(random() * first.length)];
    const parts = initial.split(" ");
    let breaks = 0,
      rank = 0;
    let close = false;
    while (parts.length < max && !/[.?!]$/.test(parts.at(-1)!)) {
      const prev = parts.at(-1)!.toLowerCase();
      const prevTwo = parts.slice(-2).join(" ").toLowerCase();
      const choices =
        (random() < 0.93 && options.get(prevTwo)) || options.get(prev);
      if (!choices?.length) break;
      const draw = random() * choices.at(-1)![1];
      const word = choices.find(([, value]) => draw < value)![0];
      if (
        word.toLowerCase() === prev ||
        parts.filter((w) => w === word).length >= 2
      )
        break;
      const key = prev + " " + word.toLowerCase();
      if (phrases.has(key)) close = true;
      const wt = next.get(prevTwo)?.get(word);
      if (!wt) breaks++;
      else rank += Math.log1p(wt);
      if (breaks > 1) break;
      parts.push(word);
    }
    const en = parts.join(" ");
    if (parts.length < min || !/[.?!]$/.test(en) || taken.has(exampleKey(en)))
      continue;
    if (phrases.size && !close) continue;
    if (!endings.get(initial)!.has(en.at(-1)!)) continue;
    if (parts.some((x, i) => i > 0 && parts[i - 1] === x)) continue;
    if (
      /^(?:Do|Does|Did|Can|May|Will|Should|Could|Have)\s+(?!I\b|you\b|we\b|they\b|he\b|she\b|it\b|the\b|this\b|that\b)/.test(
        en,
      )
    )
      continue;
    if (
      /^(Want|Would|Where|When|How|What|Who|Why|Is it)\b/.test(en) &&
      !en.endsWith("?")
    )
      continue;
    if (
      /^(I |I'll |I'd |I'm |Let's |We |You |She |They |He |My |Your )/.test(
        en,
      ) &&
      en.endsWith("?")
    )
      continue;
    if (
      /^(My |Your |Our |The |A |An )/.test(en) &&
      !/\b(is|are|was|were|will|can|\w+(?:s|ed))\b/i.test(en)
    )
      continue;
    if (/\b(?:is|are|has|have) (?:is|are|has|have)\b/i.test(en)) continue;
    if (/^(?:Let's|I'll|I want to) .*(?:with me|for me)\b/i.test(en)) continue;
    if (
      !/^[A-Z]/.test(en) ||
      /\b(a|an|the|to|my|your|his|her|our|of|for|and|or|if|with|before|because)[.?!]$/i.test(
        en,
      )
    )
      continue;
    if (/[.?!].|,[.?!]|\b(?:an [bcdfgjklmnpqrstvwxz]|a [aei])\w+/i.test(en))
      continue;
    if (
      level >= 6 &&
      !/\b(because|if|when|and|but|so|that|until|while|though|since|unless|after|before|who|which|once|whether|as)\b/i.test(
        en,
      )
    )
      continue;
    taken.add(exampleKey(en));
    const rare = parts
      .map(exampleKey)
      .filter((w) => core.has(w) && !background.has(w)).length;
    results.push({
      en,
      score: rank / parts.length - breaks * 1.2 + Math.min(1, rare),
    });
  }
  return results
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((r) => r.en);
}
