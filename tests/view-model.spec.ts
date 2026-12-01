import { describe, expect, it } from "vitest";
import { buildErrorMap, buildFieldViews, TYPE_LABELS } from "../miniprogram/domain/view-model";
import { buildTemplate } from "./fixtures";
import { createAnswers } from "../miniprogram/domain/reducer";

describe("buildFieldViews", () => {
  it("按模板顺序渲染全部字段并带题型标签", () => {
    const template = buildTemplate();
    const fields = buildFieldViews(template, createAnswers(template), {}, false);
    expect(fields.length).toBe(7);
    expect(fields.map((field) => field.type)).toEqual(["text", "textarea", "single", "multi", "file", "number", "date"]);
    expect(fields[0].ordinal).toBe("1");
    expect(fields[0].typeLabel).toBe(TYPE_LABELS.text);
    expect(fields.map((field) => field.anchorId)[0]).toBe("q-q_text");
  });

  it("多行文本给出字数计数，未填写时为 0/上限", () => {
    const template = buildTemplate();
    const fields = buildFieldViews(template, createAnswers(template), {}, false);
    expect(fields[1].charText).toBe("0/30");
    expect(fields[1].charLimit).toBe(30);
  });

  it("多选与附件分别投影为 selections / files", () => {
    const template = buildTemplate();
    const answers = createAnswers(template);
    answers.q_multi = ["x"];
    answers.q_file = [{ id: "f1", name: "计划书.pdf", size: 2 * 1024 * 1024, ext: "pdf", status: "uploading", progress: 40 }];
    const fields = buildFieldViews(template, answers, {}, false);
    expect(fields[3].selections).toEqual(["x"]);
    expect(fields[4].files[0]).toMatchObject({ sizeText: "2.0 MB", progressText: "40%" });
    expect(fields[4].acceptText).toBe("pdf、jpg、png、pptx");
  });

  it("错误文案按题目挂载，只读态下发 disabled", () => {
    const template = buildTemplate();
    const fields = buildFieldViews(template, createAnswers(template), { q_text: "请填写「姓名」" }, true);
    expect(fields[0].error).toBe("请填写「姓名」");
    expect(fields[0].disabled).toBe(true);
    expect(fields[1].error).toBe("");
  });
});

describe("buildErrorMap", () => {
  it("同一题只保留第一条错误", () => {
    const map = buildErrorMap([
      { questionId: "q1", message: "第一条" },
      { questionId: "q1", message: "第二条" },
      { questionId: "q2", message: "另一题" },
    ]);
    expect(map).toEqual({ q1: "第一条", q2: "另一题" });
  });
});
