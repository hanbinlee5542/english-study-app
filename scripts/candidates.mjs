// Usage: pnpm candidates [주제 Lv 등급 [개수 [seed]]]. Never read profiles or import files.
import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { gaps, grades, proposeWithSources, topics } from "./drafts.ts";

const text = (path) => readFile(path, "utf8");
const lines = async (path, sep = "|") =>
  (await text(path))
    .trim()
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#"))
    .map((l) => l.split(sep));
const [metadata, frames, rows, expressions, checked = []] = JSON.parse(
  gunzipSync(await readFile("public/data/lessons.bin")),
);
const pool = [...checked];
const examples = [];
const exclude = checked.flatMap((entry) => entry.alt ?? []);
for (const [n, , topic, grade, content, , , alt] of rows) {
  const level = frames[n][1];
  if (level >= 3)
    pool.push({ en: content.replaceAll("~", " "), topic, grade, level });
  exclude.push(...alt);
}
for (const path of ["sentences", "long"]) {
  for (const [level, grade, topic, en, , , alt] of await lines(
    "src/content/" + path + ".txt",
  )) {
    if (+level >= 3)
      pool.push({
        en: en.replaceAll("~", ""),
        level: +level,
        grade: +grade,
        topic,
      });
    if (alt && path === "sentences") exclude.push(...alt.split(","));
  }
}
function illustration(grade, topics, en) {
  if (!en) return;
  const n = en.split(/\s+/).length;
  for (const topic of topics.split("/"))
    examples.push({
      en,
      level: n <= 5 ? 3 : n <= 8 ? 4 : n <= 11 ? 5 : 6,
      grade: +grade,
      topic,
    });
}
for (const [grade, topic, , , example, , , , sense] of expressions) {
  illustration(grade, topic, example);
  if (sense)
    for (const [g, t, , , other] of sense[2]) illustration(g, t, other);
}
for (const [, grade, topic, , , , example] of await lines(
  "src/content/featured.txt",
))
  illustration(grade, topic, example);
for (const [grade, topic, , , , , data, example] of await lines(
  "public/data/words.tsv",
  "\t",
)) {
  if (data)
    for (const [g, t, , , , sentence] of JSON.parse(data))
      illustration(g, t, sentence);
  else illustration(grade, topic, example);
}
const [topic, lv, name, count = "24", seed = "1"] = process.argv
  .slice(2)
  .filter((arg) => arg !== "--sources");
const missing = gaps(pool);
if (!topic) {
  console.log("주제와 길이, 어휘 등급에 맞는 10문제 중 일부가 부족한 조합");
  for (const g of missing.filter((g) => g.count))
    console.log(
      g.topic,
      g.level,
      grades[g.grade],
      g.count + "개",
      g.missing + "개 부족",
    );
  console.log(
    "미등록 조합",
    missing.filter((g) => !g.count).length,
    "개. 교육적으로 적절한 조합만 선별하세요.",
  );
  console.log("예시  pnpm candidates 건강 3 Pre-A1 12");
} else {
  const grade = grades.indexOf(name);
  const level = Number(lv);
  if (!topics.includes(topic) || grade < 0 || !Number.isInteger(+seed))
    throw Error("주제, 단계, 등급을 확인하세요.");
  const verbs = await lines("content/verb-en.txt", " ");
  const verbRows = await lines("src/content/forms.txt", " ");
  for (const [lemma, ...forms] of verbRows) {
    if (lemma === "@verb") continue;
    if (lemma.startsWith("@")) break;
    if (!lemma.includes(":")) verbs.push([lemma, ...forms]);
  }
  const suggestions = proposeWithSources([...pool, ...examples], exclude, {
    verbs,
    level,
    topic,
    grade,
    limit: +count,
    seed: +seed,
  });
  const gap = missing.find(
    (g) => g.topic === topic && g.level === level && g.grade === grade,
  );
  console.log(
    JSON.stringify(
      {
        status: "draft",
        source: "dayling-ngram-v2",
        corpus: metadata.release,
        topic,
        level,
        grade,
        missing: gap?.missing ?? 0,
        seed: +seed,
        drafts: suggestions.map((draft) => draft.en),
        evidence: process.argv.includes("--sources") ? suggestions : undefined,
      },
      null,
      2,
    ),
  );
}
