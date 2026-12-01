import { describe, expect, it } from "vitest";
import { buildQuestions, buildTemplate } from "./fixtures";
import {
  addPickedFiles,
  answeredCount,
  cloneAnswers,
  completionRatio,
  createAnswers,
  normalizeMultiSelection,
  normalizeTextInput,
  removeFileById,
  setAnswer,
  setFileProgress,
  toggleMultiSelection,
} from "../miniprogram/domain/reducer";

const questions = buildQuestions();
const textQuestion = questions[0];
const multiQuestion = questions[3];
const fileQuestion = questions[4];

describe("createAnswers", () => {
  it("按题型给出空值", () => {
    const answers = createAnswers(buildTemplate());
    expect(answers.q_text).toBe("");
    expect(answers.q_multi).toEqual([]);
    expect(answers.q_file).toEqual([]);
    expect(Object.keys(answers).length).toBe(7);
  });
});

describe("setAnswer 不可变", () => {
  it("返回新对象且不改动原对象", () => {
    const base = createAnswers(buildTemplate());
    const next = setAnswer(base, "q_text", "林一舟");
    expect(base.q_text).toBe("");
    expect(next.q_text).toBe("林一舟");
    expect(next).not.toBe(base);
  });

  it("cloneAnswers 复制数组值而非共享引用", () => {
    const base = { q_multi: ["x"] } as Record<string, string[]>;
    const clone = cloneAnswers(base);
    (clone.q_multi as string[]).push("y");
    expect(base.q_multi).toEqual(["x"]);
  });
});

describe("normalizeTextInput", () => {
  it("超过 maxLength 截断", () => {
    expect(normalizeTextInput(textQuestion, "一二三四五六七八九十十一")).toBe("一二三四五六七八九十");
    expect(normalizeTextInput(textQuestion, "短名")).toBe("短名");
  });
});

describe("normalizeMultiSelection", () => {
  it("过滤未知选项、去重并按 maxSelect 截断", () => {
    expect(normalizeMultiSelection(multiQuestion, ["x", "x", "z", "unknown"])).toEqual(["x", "z"]);
    expect(normalizeMultiSelection(multiQuestion, ["x", "y", "z"]).length).toBe(2);
  });

  it("toggleMultiSelection 支持选中与取消", () => {
    expect(toggleMultiSelection(multiQuestion, ["x"], "y")).toEqual(["x", "y"]);
    expect(toggleMultiSelection(multiQuestion, ["x", "y"], "x")).toEqual(["y"]);
    expect(toggleMultiSelection(multiQuestion, ["x", "y"], "z")).toEqual(["x", "y"]);
  });
});

describe("addPickedFiles", () => {
  it("合法文件进入答案并标记上传中", () => {
    const result = addPickedFiles(fileQuestion, [], [{ name: "计划书.pdf", size: 2048 }]);
    expect(result.rejected.length).toBe(0);
    expect(result.files.length).toBe(1);
    expect(result.files[0]).toMatchObject({ name: "计划书.pdf", ext: "pdf", status: "uploading", progress: 0 });
  });

  it("25MB 文件被拒绝且不进入答案（不上传）", () => {
    const result = addPickedFiles(fileQuestion, [], [{ name: "超限.pdf", size: 25 * 1024 * 1024 }]);
    expect(result.files.length).toBe(0);
    expect(result.rejected[0].code).toBe("too_large");
  });

  it("批量选择时逐个判定，只保留合法文件", () => {
    const result = addPickedFiles(fileQuestion, [], [
      { name: "合法.pdf", size: 1024 },
      { name: "超限.pdf", size: 25 * 1024 * 1024 },
      { name: "说明.txt", size: 1024 },
    ]);
    expect(result.files.map((file) => file.name)).toEqual(["合法.pdf"]);
    expect(result.rejected.map((item) => item.code)).toEqual(["too_large", "bad_type"]);
  });

  it("已有 5 个文件时第 6 个被拒绝", () => {
    const existing = [1, 2, 3, 4, 5].map((index) => ({
      id: "f" + index,
      name: "f" + index + ".pdf",
      size: 1024,
      ext: "pdf",
      status: "done" as const,
      progress: 100,
    }));
    const result = addPickedFiles(fileQuestion, existing, [{ name: "f6.pdf", size: 1024 }]);
    expect(result.files.length).toBe(5);
    expect(result.rejected[0].code).toBe("too_many");
  });
});

describe("文件进度与删除", () => {
  it("进度到 100 时状态变为已上传", () => {
    const files = [{ id: "f1", name: "a.pdf", size: 1024, ext: "pdf", status: "uploading" as const, progress: 0 }];
    expect(setFileProgress(files, "f1", 40)[0]).toMatchObject({ progress: 40, status: "uploading" });
    expect(setFileProgress(files, "f1", 100)[0]).toMatchObject({ progress: 100, status: "done" });
    expect(setFileProgress(files, "f1", 300)[0].progress).toBe(100);
  });

  it("按 id 删除文件", () => {
    const files = [
      { id: "f1", name: "a.pdf", size: 1024, ext: "pdf", status: "done" as const, progress: 100 },
      { id: "f2", name: "b.pdf", size: 1024, ext: "pdf", status: "done" as const, progress: 100 },
    ];
    expect(removeFileById(files, "f1").map((file) => file.id)).toEqual(["f2"]);
    expect(removeFileById(files, "nope").length).toBe(2);
  });
});

describe("填写进度", () => {
  it("answeredCount 与 completionRatio 反映真实填写数", () => {
    const template = buildTemplate();
    const answers = createAnswers(template);
    expect(answeredCount(template, answers)).toBe(0);
    expect(completionRatio(template, answers)).toBe(0);
    answers.q_text = "林一舟";
    answers.q_multi = ["x"];
    expect(answeredCount(template, answers)).toBe(2);
    expect(completionRatio(template, answers)).toBe(29);
  });
});
