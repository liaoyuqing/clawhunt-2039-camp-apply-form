import { describe, expect, it } from "vitest";
import { buildQuestions, buildTemplate, buildTemplateWith } from "./fixtures";
import {
  coerceAnswer,
  DRAFT_SCHEMA_VERSION,
  restoreDraft,
  serializeDraft,
} from "../miniprogram/domain/draft";
import { createAnswers, setAnswer } from "../miniprogram/domain/reducer";

const template = buildTemplate();

function draftOf(answers: Record<string, unknown>, overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    schema: DRAFT_SCHEMA_VERSION,
    templateId: template.templateId,
    templateVersion: template.version,
    savedAt: "2026-12-01T02:00:00.000Z",
    answers,
    ...overrides,
  });
}

describe("草稿序列化与恢复", () => {
  it("保存后能原样恢复多选与附件", () => {
    let answers = createAnswers(template);
    answers = setAnswer(answers, "q_text", "林一舟");
    answers = setAnswer(answers, "q_multi", ["x", "y"]);
    answers = setAnswer(answers, "q_file", [
      { id: "f1", name: "计划书.pdf", size: 2048, ext: "pdf", status: "done", progress: 100 },
    ]);
    const restored = restoreDraft(serializeDraft(template, answers, "2026-12-01T02:00:00.000Z"), template);
    expect(restored.reason).toBe("restored");
    expect(restored.answers.q_text).toBe("林一舟");
    expect(restored.answers.q_multi).toEqual(["x", "y"]);
    expect((restored.answers.q_file as unknown[]).length).toBe(1);
    expect(restored.savedAt).toBe("2026-12-01T02:00:00.000Z");
    // 序列化时全部题目都带默认值，空文本与空多选也算「原样可用」；空单选/数字/日期无法转换，记入 droppedIds。
    expect(restored.restoredIds).toEqual(["q_text", "q_textarea", "q_multi", "q_file"]);
    expect(restored.droppedIds).toEqual(["q_single", "q_number", "q_date"]);
  });

  it("没有草稿时返回空表单", () => {
    const restored = restoreDraft(null, template);
    expect(restored.reason).toBe("empty");
    expect(restored.answers.q_text).toBe("");
    expect(restored.answers.q_multi).toEqual([]);
  });

  it("坏 JSON 与不支持的 schema 都回落到空表单", () => {
    expect(restoreDraft("{not-json", template).reason).toBe("malformed");
    expect(restoreDraft(JSON.stringify({ schema: 99, templateId: template.templateId, answers: {} }), template).reason).toBe(
      "schema_unsupported",
    );
    expect(restoreDraft(JSON.stringify([]), template).reason).toBe("malformed");
  });

  it("其它模板的草稿被忽略", () => {
    const restored = restoreDraft(draftOf({ q_text: "别人的" }, { templateId: "tpl-other" }), template);
    expect(restored.reason).toBe("template_mismatch");
    expect(restored.answers.q_text).toBe("");
  });
});

describe("题型配置变更后的容错", () => {
  it("模板删除题目时旧答案被丢弃", () => {
    const smaller = buildTemplateWith(buildQuestions().slice(0, 3));
    const restored = restoreDraft(draftOf({ q_text: "林一舟", q_multi: ["x"], q_removed: "旧值" }), smaller);
    expect(restored.droppedIds).toContain("q_removed");
    expect(restored.answers.q_multi).toBeUndefined();
    expect(restored.answers.q_text).toBe("林一舟");
  });

  it("模板新增题目时补空值", () => {
    const questions = buildQuestions();
    const bigger = buildTemplateWith([
      ...questions,
      { id: "q_new", type: "text", title: "新增题", required: false, maxLength: 20 },
    ]);
    const restored = restoreDraft(draftOf({ q_text: "林一舟" }), bigger);
    expect(restored.answers.q_new).toBe("");
    expect(restored.restoredIds).toContain("q_text");
  });

  it("单选改多选时把旧值转成单元素数组", () => {
    const questions = buildQuestions();
    const changed = buildTemplateWith(
      questions.map((question) =>
        question.id === "q_multi"
          ? { ...question, type: "multi" as const, options: [{ value: "x", label: "资源甲" }, { value: "y", label: "资源乙" }] }
          : question,
      ),
    );
    const converted = coerceAnswer(changed.questions[3], "x");
    expect(converted).toEqual({ value: ["x"], coerced: true });
    const restored = restoreDraft(draftOf({ q_multi: "x" }), changed);
    expect(restored.answers.q_multi).toEqual(["x"]);
    expect(restored.coercedIds).toContain("q_multi");
  });

  it("多选改单选时取第一个有效选项", () => {
    const questions = buildQuestions();
    const changed = buildTemplateWith(
      questions.map((question) => (question.id === "q_multi" ? { ...question, type: "single" as const, maxSelect: undefined } : question)),
    );
    const converted = coerceAnswer(changed.questions[3], ["y", "z"]);
    expect(converted).toEqual({ value: "y", coerced: true });
  });

  it("选项被删除后旧选中值失效并回落空值", () => {
    const questions = buildQuestions();
    const changed = buildTemplateWith(
      questions.map((question) =>
        question.id === "q_single" ? { ...question, options: [{ value: "b", label: "乙" }] } : question,
      ),
    );
    const restored = restoreDraft(draftOf({ q_single: "a" }), changed);
    expect(restored.answers.q_single).toBe("");
    expect(restored.droppedIds).toContain("q_single");
  });

  it("多选里失效的选项被过滤，保留仍有效的", () => {
    const questions = buildQuestions();
    const changed = buildTemplateWith(
      questions.map((question) =>
        question.id === "q_multi" ? { ...question, options: [{ value: "x", label: "资源甲" }], maxSelect: 1 } : question,
      ),
    );
    const restored = restoreDraft(draftOf({ q_multi: ["x", "y"] }), changed);
    expect(restored.answers.q_multi).toEqual(["x"]);
    expect(restored.coercedIds).toContain("q_multi");
  });

  it("文本题 maxLength 变小时旧值被截断", () => {
    const questions = buildQuestions();
    const changed = buildTemplateWith(
      questions.map((question) => (question.id === "q_text" ? { ...question, maxLength: 3 } : question)),
    );
    const restored = restoreDraft(draftOf({ q_text: "一二三四五" }), changed);
    expect(restored.answers.q_text).toBe("一二三");
    expect(restored.coercedIds).toContain("q_text");
  });

  it("附件题规则收紧后不合规文件被丢弃", () => {
    const questions = buildQuestions();
    const changed = buildTemplateWith(
      questions.map((question) =>
        question.id === "q_file"
          ? { ...question, attachment: { maxSizeMB: 1, maxCount: 5, accept: ["pdf"] } }
          : question,
      ),
    );
    const restored = restoreDraft(
      draftOf({
        q_file: [
          { id: "f1", name: "ok.pdf", size: 1024, ext: "pdf" },
          { id: "f2", name: "big.pdf", size: 5 * 1024 * 1024, ext: "pdf" },
          { id: "f3", name: "pic.png", size: 1024, ext: "png" },
        ],
      }),
      changed,
    );
    const files = restored.answers.q_file as { name: string; status: string }[];
    expect(files.length).toBe(1);
    expect(files[0].name).toBe("ok.pdf");
    expect(files[0].status).toBe("done");
    expect(restored.coercedIds).toContain("q_file");
  });

  it("单题值类型异常不影响其它题目恢复", () => {
    const restored = restoreDraft(draftOf({ q_text: 123, q_textarea: "正常", q_number: "abc" }), template);
    expect(restored.answers.q_text).toBe("");
    expect(restored.answers.q_textarea).toBe("正常");
    expect(restored.answers.q_number).toBe("");
    expect(restored.droppedIds).toContain("q_text");
    expect(restored.droppedIds).toContain("q_number");
  });
});
