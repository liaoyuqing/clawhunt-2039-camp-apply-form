import { DEFAULT_ATTACHMENT_RULE, DEFAULT_MAX_LENGTH, QUESTION_TYPES } from "./types";
import type { ApplyTemplate, AttachmentRule, Question, QuestionOption, QuestionType } from "./types";

export class TemplateSchemaError extends Error {
  readonly path: string;

  constructor(path: string, message: string) {
    super(path + ": " + message);
    this.name = "TemplateSchemaError";
    this.path = path;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(source: Record<string, unknown>, key: string, path: string, fallback?: string): string {
  const value = source[key];
  if (typeof value === "string") return value;
  if (value === undefined || value === null) {
    if (fallback !== undefined) return fallback;
    throw new TemplateSchemaError(path + "." + key, "缺少字符串字段");
  }
  throw new TemplateSchemaError(path + "." + key, "应为字符串");
}

function readNumber(source: Record<string, unknown>, key: string, path: string, fallback?: number): number | undefined {
  const value = source[key];
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (value === undefined || value === null) return fallback;
  throw new TemplateSchemaError(path + "." + key, "应为数字");
}

function readOptions(value: unknown, path: string): QuestionOption[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new TemplateSchemaError(path + ".options", "单选/多选题至少需要一个选项");
  }
  const seen = new Set<string>();
  return value.map((item, index) => {
    const itemPath = path + ".options[" + index + "]";
    if (!isRecord(item)) throw new TemplateSchemaError(itemPath, "应为对象");
    const optionValue = readString(item, "value", itemPath);
    const label = readString(item, "label", itemPath, optionValue);
    if (seen.has(optionValue)) throw new TemplateSchemaError(itemPath + ".value", "选项值重复");
    seen.add(optionValue);
    return { value: optionValue, label };
  });
}

function readAttachment(value: unknown, path: string): AttachmentRule {
  if (value === undefined || value === null) return { ...DEFAULT_ATTACHMENT_RULE, accept: [...DEFAULT_ATTACHMENT_RULE.accept] };
  if (!isRecord(value)) throw new TemplateSchemaError(path, "应为对象");
  const acceptValue = value.accept;
  if (!Array.isArray(acceptValue) || acceptValue.length === 0) {
    throw new TemplateSchemaError(path + ".accept", "应为非空扩展名数组");
  }
  const accept = acceptValue.map((item) => {
    if (typeof item !== "string" || item.trim() === "") {
      throw new TemplateSchemaError(path + ".accept", "扩展名应为非空字符串");
    }
    return item.trim().toLowerCase().replace(/^\./, "");
  });
  const maxSizeMB = readNumber(value, "maxSizeMB", path, DEFAULT_ATTACHMENT_RULE.maxSizeMB);
  const maxCount = readNumber(value, "maxCount", path, DEFAULT_ATTACHMENT_RULE.maxCount);
  if (maxSizeMB === undefined || maxSizeMB <= 0) throw new TemplateSchemaError(path + ".maxSizeMB", "应大于 0");
  if (maxCount === undefined || maxCount <= 0) throw new TemplateSchemaError(path + ".maxCount", "应大于 0");
  return { maxSizeMB, maxCount, accept };
}

function readQuestion(value: unknown, index: number): Question {
  const path = "questions[" + index + "]";
  if (!isRecord(value)) throw new TemplateSchemaError(path, "应为对象");
  const id = readString(value, "id", path);
  if (id.trim() === "") throw new TemplateSchemaError(path + ".id", "不能为空");
  const type = readString(value, "type", path) as QuestionType;
  if (!QUESTION_TYPES.includes(type)) {
    throw new TemplateSchemaError(path + ".type", "不支持的题型 " + String(type));
  }
  const requiredValue = value.required;
  if (requiredValue !== undefined && typeof requiredValue !== "boolean") {
    throw new TemplateSchemaError(path + ".required", "应为布尔值");
  }
  const question: Question = {
    id,
    type,
    title: readString(value, "title", path),
    required: requiredValue === true,
  };
  const placeholder = value.placeholder;
  if (typeof placeholder === "string") question.placeholder = placeholder;
  const help = value.help;
  if (typeof help === "string") question.help = help;
  if (type === "text" || type === "textarea") {
    const fallback = DEFAULT_MAX_LENGTH[type];
    const maxLength = readNumber(value, "maxLength", path, fallback);
    if (maxLength === undefined || maxLength <= 0) throw new TemplateSchemaError(path + ".maxLength", "应大于 0");
    question.maxLength = maxLength;
  }
  if (type === "single" || type === "multi") {
    question.options = readOptions(value.options, path);
    if (type === "multi") {
      const maxSelect = readNumber(value, "maxSelect", path, question.options.length);
      if (maxSelect === undefined || maxSelect <= 0) throw new TemplateSchemaError(path + ".maxSelect", "应大于 0");
      if (maxSelect > question.options.length) {
        throw new TemplateSchemaError(path + ".maxSelect", "不能超过选项个数");
      }
      question.maxSelect = maxSelect;
    }
  }
  if (type === "number") {
    const min = readNumber(value, "min", path);
    const max = readNumber(value, "max", path);
    if (min !== undefined) question.min = min;
    if (max !== undefined) question.max = max;
    if (min !== undefined && max !== undefined && min > max) {
      throw new TemplateSchemaError(path, "min 不能大于 max");
    }
  }
  if (type === "date") {
    const readDate = (key: "minDate" | "maxDate"): string | undefined => {
      const raw = value[key];
      if (raw === undefined || raw === null) return undefined;
      if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        throw new TemplateSchemaError(path + "." + key, "应为 YYYY-MM-DD");
      }
      return raw;
    };
    const minDate = readDate("minDate");
    const maxDate = readDate("maxDate");
    if (minDate !== undefined) question.minDate = minDate;
    if (maxDate !== undefined) question.maxDate = maxDate;
    if (minDate !== undefined && maxDate !== undefined && minDate > maxDate) {
      throw new TemplateSchemaError(path, "minDate 不能晚于 maxDate");
    }
  }
  if (type === "file") {
    question.attachment = readAttachment(value.attachment, path + ".attachment");
  }
  return question;
}

/** 把 GET /template 的原始响应归一化成前端唯一使用的模板结构。结构非法直接抛错，不做静默兜底。 */
export function normalizeTemplate(raw: unknown): ApplyTemplate {
  if (!isRecord(raw)) throw new TemplateSchemaError("root", "应为对象");
  const templateId = readString(raw, "templateId", "root");
  const version = readNumber(raw, "version", "root");
  if (version === undefined) throw new TemplateSchemaError("root.version", "缺少版本号");
  const deadline = readString(raw, "deadline", "root");
  if (Number.isNaN(Date.parse(deadline))) throw new TemplateSchemaError("root.deadline", "应为 ISO 8601 时间");
  const questionsValue = raw.questions;
  if (!Array.isArray(questionsValue) || questionsValue.length === 0) {
    throw new TemplateSchemaError("root.questions", "至少需要一道题");
  }
  const questions = questionsValue.map((item, index) => readQuestion(item, index));
  const ids = new Set<string>();
  questions.forEach((question, index) => {
    if (ids.has(question.id)) {
      throw new TemplateSchemaError("questions[" + index + "].id", "题目 id 重复 " + question.id);
    }
    ids.add(question.id);
  });
  return {
    templateId,
    version,
    title: readString(raw, "title", "root", "训练营申请"),
    notice: readString(raw, "notice", "root", ""),
    deadline,
    questions,
  };
}

export function questionTypesOf(template: ApplyTemplate): QuestionType[] {
  const seen: QuestionType[] = [];
  template.questions.forEach((question) => {
    if (!seen.includes(question.type)) seen.push(question.type);
  });
  return seen;
}

export function findQuestion(template: ApplyTemplate, questionId: string): Question | undefined {
  return template.questions.find((question) => question.id === questionId);
}
