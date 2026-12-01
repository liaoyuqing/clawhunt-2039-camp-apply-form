import type { ApplyTemplate, Question } from "../miniprogram/domain/types";

export const FIXTURE_DEADLINE = "2026-12-20T10:00:00.000Z";

export function buildQuestions(): Question[] {
  return [
    {
      id: "q_text",
      type: "text",
      title: "姓名",
      required: true,
      placeholder: "请输入姓名",
      maxLength: 10,
    },
    {
      id: "q_textarea",
      type: "textarea",
      title: "简介",
      required: true,
      maxLength: 30,
    },
    {
      id: "q_single",
      type: "single",
      title: "方向",
      required: true,
      options: [
        { value: "a", label: "甲" },
        { value: "b", label: "乙" },
      ],
    },
    {
      id: "q_multi",
      type: "multi",
      title: "资源",
      required: true,
      maxSelect: 2,
      options: [
        { value: "x", label: "资源甲" },
        { value: "y", label: "资源乙" },
        { value: "z", label: "资源丙" },
      ],
    },
    {
      id: "q_file",
      type: "file",
      title: "附件",
      required: true,
      attachment: { maxSizeMB: 20, maxCount: 5, accept: ["pdf", "jpg", "png", "pptx"] },
    },
    {
      id: "q_number",
      type: "number",
      title: "预算",
      required: false,
      min: 0,
      max: 1000,
    },
    {
      id: "q_date",
      type: "date",
      title: "入驻日期",
      required: false,
      minDate: "2026-12-01",
      maxDate: "2027-03-01",
    },
  ];
}

export function buildTemplate(overrides: Partial<ApplyTemplate> = {}): ApplyTemplate {
  return {
    templateId: "tpl-fixture",
    version: 3,
    title: "训练营申请",
    notice: "请如实填写",
    deadline: FIXTURE_DEADLINE,
    questions: buildQuestions(),
    ...overrides,
  };
}

export function buildTemplateWith(questions: Question[], overrides: Partial<ApplyTemplate> = {}): ApplyTemplate {
  return buildTemplate({ questions, ...overrides });
}
