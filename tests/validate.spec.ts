import { describe, expect, it } from "vitest";
import { buildQuestions, buildTemplate, buildTemplateWith } from "./fixtures";
import { isBlankValue, isValidDateText, parseNumberText, validateAnswers, validateQuestion } from "../miniprogram/domain/validate";
import type { Answers } from "../miniprogram/domain/types";

function fullAnswers(): Answers {
  return {
    q_text: "林一舟",
    q_textarea: "空间运营",
    q_single: "a",
    q_multi: ["x", "y"],
    q_file: [{ id: "f1", name: "计划书.pdf", size: 1024, ext: "pdf", status: "done", progress: 100 }],
    q_number: "120",
    q_date: "2027-01-10",
  };
}

describe("基础判定", () => {
  it("空白判定覆盖字符串、数组与空值", () => {
    expect(isBlankValue("")).toBe(true);
    expect(isBlankValue("   ")).toBe(true);
    expect(isBlankValue([])).toBe(true);
    expect(isBlankValue(undefined)).toBe(true);
    expect(isBlankValue("a")).toBe(false);
  });

  it("数字字面量判定拒绝非数字串", () => {
    expect(parseNumberText("120")).toBe(120);
    expect(parseNumberText(" -8.5 ")).toBe(-8.5);
    expect(parseNumberText("12abc")).toBeNull();
    expect(parseNumberText("1e3")).toBeNull();
    expect(parseNumberText("")).toBeNull();
  });

  it("日期校验拒绝不存在的日历日", () => {
    expect(isValidDateText("2026-02-28")).toBe(true);
    expect(isValidDateText("2026-02-30")).toBe(false);
    expect(isValidDateText("2026-13-01")).toBe(false);
    expect(isValidDateText("2026/12/01")).toBe(false);
  });
});

describe("validateQuestion 必填提示", () => {
  it("各题型必填缺失给出可读提示", () => {
    const questions = buildQuestions();
    const textError = validateQuestion(questions[0], "", 0);
    expect(textError[0]).toMatchObject({ questionId: "q_text", code: "required" });
    expect(textError[0].message).toBe("请填写「姓名」");

    const singleError = validateQuestion(questions[2], "", 2);
    expect(singleError[0].message).toBe("请选择「方向」");

    const fileError = validateQuestion(questions[4], [], 4);
    expect(fileError[0].message).toBe("请上传「附件」");
  });

  it("非必填题为空不报错", () => {
    const questions = buildQuestions();
    expect(validateQuestion(questions[5], "", 5)).toEqual([]);
  });
});

describe("validateQuestion 题型规则", () => {
  it("文本超过 maxLength 报错并给出当前字数", () => {
    const questions = buildQuestions();
    const errors = validateQuestion(questions[0], "一二三四五六七八九十十一", 0);
    expect(errors[0].code).toBe("too_long");
    expect(errors[0].message).toContain("最多 10 字");
    expect(errors[0].message).toContain("12 字");
  });

  it("单选值不在选项内视为选项已更新", () => {
    const questions = buildQuestions();
    const errors = validateQuestion(questions[2], "c", 2);
    expect(errors[0].code).toBe("option_changed");
  });

  it("多选超过 maxSelect 报错", () => {
    const questions = buildQuestions();
    const errors = validateQuestion(questions[3], ["x", "y", "z"], 3);
    expect(errors[0].code).toBe("too_many_selected");
    expect(errors[0].message).toBe("最多选择 2 项");
  });

  it("数字非数字与越界分别报错", () => {
    const questions = buildQuestions();
    expect(validateQuestion(questions[5], "abc", 5)[0].code).toBe("not_number");
    expect(validateQuestion(questions[5], "-1", 5)[0].code).toBe("below_min");
    expect(validateQuestion(questions[5], "1001", 5)[0].code).toBe("above_max");
    expect(validateQuestion(questions[5], "999", 5)).toEqual([]);
  });

  it("日期非法与越界分别报错", () => {
    const questions = buildQuestions();
    expect(validateQuestion(questions[6], "2026-02-30", 6)[0].code).toBe("not_date");
    expect(validateQuestion(questions[6], "2026-11-30", 6)[0].code).toBe("below_min");
    expect(validateQuestion(questions[6], "2027-04-01", 6)[0].code).toBe("above_max");
    expect(validateQuestion(questions[6], "2027-01-10", 6)).toEqual([]);
  });

  it("附件里含超限文件时校验不通过", () => {
    const questions = buildQuestions();
    const errors = validateQuestion(
      questions[4],
      [{ id: "f1", name: "大.pdf", size: 25 * 1024 * 1024, ext: "pdf", status: "done", progress: 100 }],
      4,
    );
    expect(errors[0].code).toBe("file_too_large");
    expect(errors[0].message).toContain("超出单个上限 20 MB");
  });
});

describe("validateAnswers 汇总", () => {
  it("全部填写通过，errors 为空", () => {
    const result = validateAnswers(buildTemplate(), fullAnswers());
    expect(result.ok).toBe(true);
    expect(result.errors.length).toBe(0);
    expect(result.firstErrorId).toBeNull();
  });

  it("firstErrorId 取模板顺序中的第一项", () => {
    const answers = fullAnswers();
    answers.q_text = "";
    answers.q_multi = [];
    const result = validateAnswers(buildTemplate(), answers);
    expect(result.ok).toBe(false);
    expect(result.errors.length).toBe(2);
    expect(result.firstErrorId).toBe("q_text");
    expect(result.errors.map((item) => item.index)).toEqual([0, 3]);
  });

  it("空表单时每道必填题都产生一条错误", () => {
    const result = validateAnswers(buildTemplate(), {});
    expect(result.ok).toBe(false);
    expect(result.errors.length).toBe(5);
    expect(result.errors.map((item) => item.questionId)).toEqual(["q_text", "q_textarea", "q_single", "q_multi", "q_file"]);
  });

  it("模板里没有的答案不影响校验", () => {
    const template = buildTemplateWith(buildQuestions().slice(0, 1));
    const result = validateAnswers(template, { q_text: "林一舟", q_unknown: "x" });
    expect(result.ok).toBe(true);
  });
});
