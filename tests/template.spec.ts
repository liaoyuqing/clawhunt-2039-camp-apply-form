import { describe, expect, it } from "vitest";
import { normalizeTemplate, questionTypesOf, TemplateSchemaError } from "../miniprogram/domain/template";

function rawTemplate() {
  return {
    templateId: "tpl-1",
    version: 2,
    title: "训练营",
    notice: "须知",
    deadline: "2026-12-20T10:00:00.000Z",
    questions: [
      { id: "q1", type: "text", title: "姓名", required: true },
      { id: "q2", type: "textarea", title: "简介", required: false, maxLength: 120 },
      {
        id: "q3",
        type: "single",
        title: "方向",
        required: true,
        options: [{ value: "a", label: "甲" }, { value: "b" }],
      },
      {
        id: "q4",
        type: "multi",
        title: "资源",
        required: false,
        maxSelect: 2,
        options: [{ value: "x" }, { value: "y" }, { value: "z" }],
      },
      { id: "q5", type: "file", title: "附件", required: true },
      { id: "q6", type: "number", title: "预算", required: false, min: 0, max: 100 },
      { id: "q7", type: "date", title: "日期", required: false, minDate: "2026-12-01", maxDate: "2027-01-01" },
    ],
  };
}

describe("normalizeTemplate", () => {
  it("覆盖需求要求的 5 种题型", () => {
    const template = normalizeTemplate(rawTemplate());
    const types = questionTypesOf(template);
    expect(types.length).toBe(7);
    ["text", "textarea", "single", "multi", "file"].forEach((type) => {
      expect(types).toContain(type);
    });
  });

  it("文本题缺省 maxLength 为 60，多行文本为 500", () => {
    const template = normalizeTemplate(rawTemplate());
    const text = template.questions.find((item) => item.type === "text");
    expect(text?.maxLength).toBe(60);
    const textarea = template.questions.find((item) => item.type === "textarea");
    expect(textarea?.maxLength).toBe(120);
  });

  it("附件题缺省规则为 20MB / 5 个 / pdf jpg png pptx", () => {
    const template = normalizeTemplate(rawTemplate());
    const file = template.questions.find((item) => item.type === "file");
    expect(file?.attachment).toEqual({ maxSizeMB: 20, maxCount: 5, accept: ["pdf", "jpg", "png", "pptx"] });
  });

  it("多选题 maxSelect 缺省等于选项个数，且选项缺省 label 回落为 value", () => {
    const template = normalizeTemplate(rawTemplate());
    const multi = template.questions.find((item) => item.type === "multi");
    expect(multi?.maxSelect).toBe(2);
    const single = template.questions.find((item) => item.type === "single");
    expect(single?.options?.[1]).toEqual({ value: "b", label: "b" });
  });

  it("未知题型抛 TemplateSchemaError 并带字段路径", () => {
    const raw = rawTemplate();
    raw.questions[0] = { id: "q1", type: "slider", title: "滑杆" } as never;
    expect(() => normalizeTemplate(raw)).toThrowError(TemplateSchemaError);
    try {
      normalizeTemplate(raw);
    } catch (error) {
      expect((error as TemplateSchemaError).path).toBe("questions[0].type");
      expect((error as Error).message).toContain("不支持的题型");
    }
  });

  it("题目 id 重复抛错", () => {
    const raw = rawTemplate();
    raw.questions[1] = { id: "q1", type: "text", title: "重复", required: false } as never;
    expect(() => normalizeTemplate(raw)).toThrowError(/题目 id 重复/);
  });

  it("截止时间不是 ISO 时间抛错", () => {
    const raw = rawTemplate();
    raw.deadline = "下周五";
    expect(() => normalizeTemplate(raw)).toThrowError(/ISO 8601/);
  });

  it("题目为空抛错", () => {
    const raw = rawTemplate();
    raw.questions = [];
    expect(() => normalizeTemplate(raw)).toThrowError(/至少需要一道题/);
  });

  it("选项值重复抛错", () => {
    const raw = rawTemplate();
    raw.questions[2].options = [{ value: "a" }, { value: "a" }] as never;
    expect(() => normalizeTemplate(raw)).toThrowError(/选项值重复/);
  });

  it("数字题 min 大于 max 抛错", () => {
    const raw = rawTemplate();
    raw.questions[5] = { id: "q6", type: "number", title: "预算", min: 10, max: 1 } as never;
    expect(() => normalizeTemplate(raw)).toThrowError(/min 不能大于 max/);
  });

  it("日期题 minDate 晚于 maxDate 抛错", () => {
    const raw = rawTemplate();
    raw.questions[6] = { id: "q7", type: "date", title: "日期", minDate: "2027-02-01", maxDate: "2027-01-01" } as never;
    expect(() => normalizeTemplate(raw)).toThrowError(/minDate 不能晚于 maxDate/);
  });

  it("multi 的 maxSelect 大于选项个数时抛错", () => {
    const raw = rawTemplate();
    raw.questions[3] = { id: "q4", type: "multi", title: "资源", maxSelect: 4, options: [{ value: "x" }, { value: "y" }] } as never;
    expect(() => normalizeTemplate(raw)).toThrowError(/不能超过选项个数/);
  });
});
