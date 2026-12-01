#!/usr/bin/env node
// 离线校验交付证据：台账格式、证据文件落地、覆盖度、用例计数、禁词。
import { readFileSync } from "node:fs";
import { join, resolve, relative } from "node:path";
import {
  checkCounts,
  checkCoverage,
  checkEvidenceFiles,
  checkRecording,
  countTestCases,
  isRecordingEntry,
  FORBIDDEN_DOC_WORDS,
  FORBIDDEN_WORDS,
  listTextFiles,
  parseStates,
  scanForbidden,
} from "./evidence-lib.mjs";

const root = resolve(process.argv[2] ?? join(import.meta.dirname, ".."));
const statesText = readFileSync(join(root, "docs/checks/ac-states.log"), "utf8");
const { entries, problems } = parseStates(statesText);

const counts = countTestCases(root);
const allProblems = [
  ...problems,
  ...checkEvidenceFiles(entries, root),
  ...entries.filter(isRecordingEntry).flatMap((entry) => checkRecording(entry, root)),
  ...checkCoverage(entries),
  ...checkCounts(entries, counts),
];

listTextFiles(root).forEach((file) => {
  const isDoc = file.endsWith(".md");
  const words = isDoc ? [...FORBIDDEN_WORDS, ...FORBIDDEN_DOC_WORDS] : FORBIDDEN_WORDS;
  const hits = scanForbidden(readFileSync(file, "utf8"), words);
  if (hits.length > 0) {
    allProblems.push({ line: 0, reason: relative(root, file) + " 命中禁词 " + hits.join(",") });
  }
});

if (allProblems.length > 0) {
  allProblems.forEach((item) => process.stderr.write("FAIL " + (item.line ? "L" + item.line + " " : "") + item.reason + "\n"));
  process.stderr.write("证据校验失败：" + allProblems.length + " 项\n");
  process.exit(1);
}

process.stdout.write("证据校验通过：台账 " + entries.length + " 条，用例 " + counts.cases + " 个 / 文件 " + counts.files + " 个\n");
entries.forEach((entry) => {
  process.stdout.write(entry.ac + " " + entry.key + " = " + entry.actual + " (" + entry.file + ")\n");
});
