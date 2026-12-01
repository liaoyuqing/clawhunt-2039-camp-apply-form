import { cstDateOnly, cstDeadline } from "../../domain/deadline";
import type { ApplyTemplate } from "../../domain/types";

export interface MockTemplateOptions {
  nowMs: number;
  /** default：14 天后截止；expired：3 天前已截止。 */
  scenario?: string;
}

export const MOCK_TEMPLATE_ID = "tpl-bootcamp-2026-autumn";

/** mock 模板：覆盖 text / textarea / single / multi / file 全部 5 种需求题型，另加 number / date。 */
export function createMockTemplate(options: MockTemplateOptions): ApplyTemplate {
  const scenario = options.scenario ?? "default";
  const expired = scenario === "expired";
  return {
    templateId: MOCK_TEMPLATE_ID,
    version: 7,
    title: "产业加速训练营 · 第一期申请",
    notice:
      "本期训练营面向会员企业开放，限额 40 家。提交后 5 个工作日内完成初审，通过后进入面试环节。请如实填写，材料不实将取消资格。",
    deadline: cstDeadline(options.nowMs, expired ? -3 : 14),
    questions: [
      {
        id: "q_name",
        type: "text",
        title: "申请人姓名",
        required: true,
        placeholder: "请输入真实姓名",
        maxLength: 20,
      },
      {
        id: "q_org",
        type: "text",
        title: "企业名称",
        required: true,
        placeholder: "请输入营业执照上的企业全称",
        maxLength: 40,
      },
      {
        id: "q_intro",
        type: "textarea",
        title: "企业简介与参营诉求",
        required: true,
        placeholder: "请简要说明主营业务、资源需求与期望收获",
        maxLength: 200,
        help: "建议 100-200 字，初审将据此匹配导师。",
      },
      {
        id: "q_track",
        type: "single",
        title: "申请方向",
        required: true,
        options: [
          { value: "industry", label: "产业资源对接" },
          { value: "space", label: "空间运营升级" },
          { value: "digital", label: "数字化经营" },
        ],
      },
      {
        id: "q_resources",
        type: "multi",
        title: "希望对接的资源（最多 3 项）",
        required: true,
        maxSelect: 3,
        options: [
          { value: "capital", label: "产业资本" },
          { value: "channel", label: "渠道与客户" },
          { value: "policy", label: "政策申报" },
          { value: "talent", label: "人才招聘" },
          { value: "tech", label: "技术合作" },
        ],
      },
      {
        id: "q_budget",
        type: "number",
        title: "年度合作预算（万元）",
        required: true,
        placeholder: "请输入数字，如 120",
        min: 0,
        max: 10000,
      },
      {
        id: "q_start_date",
        type: "date",
        title: "期望入驻日期",
        required: true,
        minDate: cstDateOnly(options.nowMs, 1),
        maxDate: cstDateOnly(options.nowMs, 90),
      },
      {
        id: "q_plan",
        type: "file",
        title: "商业计划书附件",
        required: true,
        help: "支持 pdf、jpg、png、pptx，单个不超过 20 MB，最多 5 个。",
        attachment: { maxSizeMB: 20, maxCount: 5, accept: ["pdf", "jpg", "png", "pptx"] },
      },
    ],
  };
}
