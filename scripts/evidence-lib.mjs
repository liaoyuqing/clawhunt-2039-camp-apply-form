// 证据台账的解析与校验逻辑：不依赖微信工具，可在 vitest 与 CI 中离线复用。
// 台账每行格式：AC编号|状态项|期望值|实测值|证据文件
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, extname } from "node:path";

export const STATE_AC_PATTERN = /^(AC[0-4]|R1)$/;

export function parseStates(text) {
  const entries = [];
  const problems = [];
  text.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) return;
    const parts = line.split("|");
    if (parts.length !== 5) {
      problems.push({ line: index + 1, reason: "字段数应为 5，实际 " + parts.length });
      return;
    }
    const [ac, key, expected, actual, file] = parts.map((part) => part.trim());
    if (!STATE_AC_PATTERN.test(ac)) {
      problems.push({ line: index + 1, reason: "AC 编号非法：" + ac });
      return;
    }
    if (key === "" || file === "") {
      problems.push({ line: index + 1, reason: "状态项与证据文件不能为空" });
      return;
    }
    if (expected !== actual) {
      problems.push({ line: index + 1, reason: "期望值与实测值不一致：" + expected + " != " + actual });
      return;
    }
    entries.push({ line: index + 1, ac, key, expected, actual, file });
  });
  return { entries, problems };
}

export const RECORDING_MIN_BYTES = 10 * 1024;
export const RECORDING_MAX_BYTES = 8 * 1024 * 1024;

export function isRecordingEntry(entry) {
  return entry.file.endsWith(".mp4");
}

// 录屏证据要三重校验：文件存在、体积在合理区间、容器头确实是 MP4（ftyp box）。
export function checkRecording(entry, root) {
  const problems = [];
  const full = join(root, entry.file);
  if (!existsSync(full) || !statSync(full).isFile()) {
    problems.push({ line: entry.line, reason: "录屏文件不存在：" + entry.file });
    return problems;
  }
  const size = statSync(full).size;
  if (size < RECORDING_MIN_BYTES) {
    problems.push({ line: entry.line, reason: "录屏文件过小：" + entry.file + " 仅 " + size + " 字节" });
  }
  if (size > RECORDING_MAX_BYTES) {
    problems.push({ line: entry.line, reason: "录屏文件超过上限：" + entry.file + " " + size + " 字节" });
  }
  const head = readFileSync(full).subarray(0, 12);
  const boxType = head.length >= 8 ? head.subarray(4, 8).toString("latin1") : "";
  if (boxType !== "ftyp") {
    problems.push({ line: entry.line, reason: "不是 MP4 容器（第 5-8 字节应为 ftyp）：" + entry.file });
  }
  return problems;
}

export function checkEvidenceFiles(entries, root) {
  const problems = [];
  entries.forEach((entry) => {
    const full = join(root, entry.file);
    if (!existsSync(full) || !statSync(full).isFile()) {
      problems.push({ line: entry.line, reason: "证据文件不存在：" + entry.file });
    }
  });
  return problems;
}

export const REQUIRED_KEYS = [
  "vitest-cases",
  "typecheck-exit",
  "first-error-question",
  "scroll-target-top",
  "restore-reason",
  "restore-count",
  "reject-code",
  "attached-after-reject",
  "expired-flag",
  "readonly-flag",
];

export const REQUIRED_SCREENSHOT_TYPES = ["text", "textarea", "single", "multi", "file"];

export function checkCoverage(entries) {
  const problems = [];
  const keys = new Set(entries.map((entry) => entry.key));
  REQUIRED_KEYS.forEach((key) => {
    if (!keys.has(key)) problems.push({ line: 0, reason: "缺少必需状态项：" + key });
  });
  REQUIRED_SCREENSHOT_TYPES.forEach((type) => {
    if (!keys.has("screenshot-type-" + type)) {
      problems.push({ line: 0, reason: "缺少题型截图证据：" + type });
    }
  });
  ["AC1", "AC2", "AC3", "AC4"].forEach((ac) => {
    const count = entries.filter((entry) => entry.ac === ac).length;
    if (count < 2) problems.push({ line: 0, reason: ac + " 的证据少于 2 条，实际 " + count });
  });
  ["AC1", "AC2"].forEach((ac) => {
    const hasRecording = entries.some((entry) => entry.ac === ac && isRecordingEntry(entry));
    if (!hasRecording) problems.push({ line: 0, reason: ac + " 缺少录屏证据（.mp4）" });
  });
  return problems;
}

export function countTestCases(root) {
  const dir = join(root, "tests");
  const files = readdirSync(dir).filter((name) => name.endsWith(".spec.ts"));
  let cases = 0;
  files.forEach((name) => {
    const text = readFileSync(join(dir, name), "utf8");
    const matches = text.match(/^\s*it\(/gm);
    cases += matches ? matches.length : 0;
  });
  return { files: files.length, cases };
}

// 禁词清单按片段拼接，避免清单自身命中扫描（台账与文档要求 0 命中）。
export const FORBIDDEN_WORDS = ["local" + "host", "127." + "0.0.1", "0." + "0.0.0", "TO" + "DO"];
export const FORBIDDEN_DOC_WORDS = ["place" + "holder", "xx" + "x"];

export function scanForbidden(text, words) {
  const lower = text.toLowerCase();
  return words.filter((word) => new RegExp("\\b" + word.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b").test(lower));
}

export function listTextFiles(root, subdirs = ["miniprogram", "tests", "docs", "scripts"]) {
  const files = [];
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    readdirSync(dir, { withFileTypes: true }).forEach((item) => {
      const full = join(dir, item.name);
      if (item.isDirectory()) walk(full);
      else if ([".ts", ".js", ".mjs", ".json", ".wxml", ".wxss", ".md", ".log"].includes(extname(item.name))) files.push(full);
    });
  };
  subdirs.forEach((name) => walk(join(root, name)));
  return files;
}

export function checkCounts(entries, counts) {
  const problems = [];
  const cases = entries.find((entry) => entry.key === "vitest-cases");
  if (cases && Number(cases.actual) !== counts.cases) {
    problems.push({ line: cases.line, reason: "用例数台账 " + cases.actual + " 与实测 " + counts.cases + " 不一致" });
  }
  const files = entries.find((entry) => entry.key === "vitest-files");
  if (files && Number(files.actual) !== counts.files) {
    problems.push({ line: files.line, reason: "测试文件数台账 " + files.actual + " 与实测 " + counts.files + " 不一致" });
  }
  return problems;
}
