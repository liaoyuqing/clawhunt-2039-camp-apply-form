import { describe, expect, it } from "vitest";
import { join } from "node:path";
import {
  checkCounts,
  checkCoverage,
  checkEvidenceFiles,
  checkRecording,
  countTestCases,
  isRecordingEntry,
  parseStates,
  scanForbidden,
} from "../scripts/evidence-lib.mjs";

const REPO_ROOT = join(import.meta.dirname, "..");

const goodState = [
  "AC0|vitest-cases|109|109|docs/checks/test-run.log",
  "AC1|screenshot-type-text|text|text|docs/checks/screenshots/01-apply-default.jpg",
  "AC1|first-error-question|q_resources|q_resources|docs/checks/logs/06-apply-submit-scroll-error.log",
  "AC2|restore-reason|restored|restored|docs/checks/logs/05-apply-draft-restored.log",
  "AC3|reject-code|too_large|too_large|docs/checks/logs/07-apply-oversize-reject.log",
  "AC4|readonly-flag|true|true|docs/checks/logs/08-apply-expired-readonly.log",
].join("\n");

describe("parseStates", () => {
  it("解析合法台账并忽略注释与空行", () => {
    const { entries, problems } = parseStates("# 注释\n\n" + goodState);
    expect(problems).toEqual([]);
    expect(entries.length).toBe(6);
    expect(entries[1]).toMatchObject({ ac: "AC1", key: "screenshot-type-text", actual: "text" });
  });

  it("字段数不足时报错（反向对照）", () => {
    const { entries, problems } = parseStates("AC1|first-error-question|q_resources|q_resources");
    expect(entries.length).toBe(0);
    expect(problems[0].reason).toContain("字段数应为 5");
  });

  it("期望值与实测值不一致时报错（反向对照）", () => {
    const { problems } = parseStates("AC3|reject-code|too_large|bad_type|docs/checks/logs/07-apply-oversize-reject.log");
    expect(problems[0].reason).toContain("期望值与实测值不一致");
  });

  it("非法 AC 编号时报错（反向对照）", () => {
    const { problems } = parseStates("AC9|x|1|1|docs/checks/test-run.log");
    expect(problems[0].reason).toContain("AC 编号非法");
  });
});

describe("真实台账", () => {
  it("仓库内的 ac-states.log 全部合法且证据文件齐全", async () => {
    const { readFileSync } = await import("node:fs");
    const text = readFileSync(join(REPO_ROOT, "docs/checks/ac-states.log"), "utf8");
    const { entries, problems } = parseStates(text);
    expect(problems).toEqual([]);
    expect(entries.length).toBeGreaterThanOrEqual(28);
    expect(checkEvidenceFiles(entries, REPO_ROOT)).toEqual([]);
  });

  it("证据文件缺失会被点名（反向对照）", () => {
    const problems = checkEvidenceFiles(
      [{ line: 1, ac: "AC1", key: "x", expected: "1", actual: "1", file: "docs/checks/not-exist.jpg" }],
      REPO_ROOT,
    );
    expect(problems[0].reason).toContain("证据文件不存在");
  });
});

describe("checkRecording", () => {
  it("真实录屏通过：存在、体积达标、容器头是 ftyp", async () => {
    const { readFileSync } = await import("node:fs");
    const { entries } = parseStates(readFileSync(join(REPO_ROOT, "docs/checks/ac-states.log"), "utf8"));
    const recordings = entries.filter(isRecordingEntry);
    expect(recordings.length).toBeGreaterThanOrEqual(2);
    const problems = recordings.flatMap((entry: { line: number; file: string }) => checkRecording(entry, REPO_ROOT));
    expect(problems).toEqual([]);
  });

  it("录屏文件缺失时报错（反向对照）", () => {
    const problems = checkRecording({ line: 1, file: "docs/checks/recordings/not-exist.mp4" }, REPO_ROOT);
    expect(problems[0].reason).toContain("录屏文件不存在");
  });

  it("录屏文件过小或容器头不对时报错（反向对照）", async () => {
    const { mkdtempSync, writeFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const dir = mkdtempSync(join(tmpdir(), "rec-"));
    writeFileSync(join(dir, "tiny.mp4"), "not-a-video");
    const tiny = checkRecording({ line: 2, file: "tiny.mp4" }, dir);
    expect(tiny.some((item: { reason: string }) => item.reason.includes("录屏文件过小"))).toBe(true);
    expect(tiny.some((item: { reason: string }) => item.reason.includes("不是 MP4 容器"))).toBe(true);
  });
});

describe("checkCoverage", () => {
  it("缺必需状态项或缺题型截图时报错（反向对照）", () => {
    const { entries } = parseStates("AC1|x|1|1|docs/checks/test-run.log");
    const problems = checkCoverage(entries);
    expect(problems.some((item: { reason: string }) => item.reason.includes("缺少必需状态项"))).toBe(true);
    expect(problems.some((item: { reason: string }) => item.reason.includes("缺少题型截图证据"))).toBe(true);
    expect(problems.some((item: { reason: string }) => item.reason.includes("证据少于 2 条"))).toBe(true);
    expect(problems.some((item: { reason: string }) => item.reason.includes("缺少录屏证据"))).toBe(true);
  });
});

describe("countTestCases / checkCounts", () => {
  it("台账记录的用例数与仓库真实用例数一致", async () => {
    const { readFileSync } = await import("node:fs");
    const { entries } = parseStates(readFileSync(join(REPO_ROOT, "docs/checks/ac-states.log"), "utf8"));
    const counts = countTestCases(REPO_ROOT);
    expect(counts.cases).toBeGreaterThan(100);
    expect(checkCounts(entries, counts)).toEqual([]);
  });

  it("台账写的用例数与实测不一致时报错（反向对照）", () => {
    const entries = [{ line: 1, ac: "AC0", key: "vitest-cases", expected: "1", actual: "1", file: "x" }];
    const problems = checkCounts(entries, { files: 12, cases: 109 });
    expect(problems[0].reason).toContain("不一致");
  });
});

describe("scanForbidden", () => {
  it("命中禁词时返回命中项（反向对照）", () => {
    const hits = scanForbidden("见 http://local" + "host:3000 与 TO" + "DO 待办", ["local" + "host", "TO" + "DO"]);
    expect(hits.length).toBe(2);
  });

  it("正常代码不命中禁词", () => {
    expect(scanForbidden('const url = "https://api.example.com/v1";', ["local" + "host"])).toEqual([]);
  });
});
