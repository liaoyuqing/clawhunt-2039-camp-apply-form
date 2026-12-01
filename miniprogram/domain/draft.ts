import { createAnswers, defaultValueFor } from "./reducer";
import { isValidDateText, parseNumberText } from "./validate";
import { inferExtension, MB } from "./file-policy";
import type { Answers, ApplyTemplate, FileRef, Question } from "./types";

export const DRAFT_SCHEMA_VERSION = 1;
/** 本地草稿存储键；带模板族版本，避免与其它表单互相覆盖。 */
export const DRAFT_STORAGE_KEY = "bootcamp_apply_draft_v1";

export interface DraftEnvelope {
  schema: number;
  templateId: string;
  templateVersion: number;
  savedAt: string;
  answers: Answers;
}

export function buildDraftEnvelope(template: ApplyTemplate, answers: Answers, savedAt: string): DraftEnvelope {
  return {
    schema: DRAFT_SCHEMA_VERSION,
    templateId: template.templateId,
    templateVersion: template.version,
    savedAt,
    answers,
  };
}

export function serializeDraft(template: ApplyTemplate, answers: Answers, savedAt: string): string {
  return JSON.stringify(buildDraftEnvelope(template, answers, savedAt));
}

export type RestoreReason = "empty" | "malformed" | "schema_unsupported" | "template_mismatch" | "restored";

export interface RestoreResult {
  answers: Answers;
  /** 原样可用的题目 id。 */
  restoredIds: string[];
  /** 草稿里有、模板里已没有的题目 id（直接丢弃）。 */
  droppedIds: string[];
  /** 题型/选项/长度发生变化后仍能兼容转换的题目 id。 */
  coercedIds: string[];
  reason: RestoreReason;
  savedAt: string | null;
}

interface CoerceResult {
  value: string | string[] | FileRef[];
  coerced: boolean;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function coerceFileList(question: Question, value: unknown): CoerceResult | null {
  if (!Array.isArray(value)) return null;
  const rule = question.attachment;
  if (!rule) return null;
  const accept = rule.accept.map((item) => item.toLowerCase());
  const files: FileRef[] = [];
  let coerced = false;
  value.forEach((item) => {
    if (typeof item !== "object" || item === null) {
      coerced = true;
      return;
    }
    const record = item as Record<string, unknown>;
    const name = typeof record.name === "string" ? record.name : "";
    const size = typeof record.size === "number" ? record.size : 0;
    if (name === "" || size <= 0) {
      coerced = true;
      return;
    }
    const ext = inferExtension(name);
    if (!accept.includes(ext) || size > rule.maxSizeMB * MB) {
      coerced = true;
      return;
    }
    files.push({
      id: typeof record.id === "string" && record.id !== "" ? record.id : "rf-" + (files.length + 1),
      name,
      size,
      ext,
      status: "done",
      progress: 100,
    });
  });
  if (files.length > rule.maxCount) {
    coerced = true;
    files.splice(rule.maxCount);
  }
  if (files.length === 0) return null;
  return { value: files, coerced };
}

/** 把旧草稿的单个答案转换到当前题目定义；无法转换返回 null（回落到空值）。 */
export function coerceAnswer(question: Question, value: unknown): CoerceResult | null {
  if (value === undefined || value === null) return null;
  switch (question.type) {
    case "text":
    case "textarea": {
      if (typeof value !== "string") return null;
      const limit = question.maxLength ?? Number.MAX_SAFE_INTEGER;
      if (value.length > limit) return { value: value.slice(0, limit), coerced: true };
      return { value, coerced: false };
    }
    case "number": {
      const text = typeof value === "number" ? String(value) : typeof value === "string" ? value : "";
      if (parseNumberText(text) === null) return null;
      return { value: text, coerced: typeof value === "number" };
    }
    case "date": {
      if (typeof value !== "string" || !isValidDateText(value)) return null;
      return { value, coerced: false };
    }
    case "single": {
      const allowed = (question.options ?? []).map((option) => option.value);
      if (typeof value === "string") {
        return allowed.includes(value) ? { value, coerced: false } : null;
      }
      const first = asStringArray(value).find((item) => allowed.includes(item));
      return first === undefined ? null : { value: first, coerced: true };
    }
    case "multi": {
      const allowed = (question.options ?? []).map((option) => option.value);
      const limit = question.maxSelect ?? allowed.length;
      const source = typeof value === "string" ? [value] : asStringArray(value);
      const unique: string[] = [];
      source.forEach((item) => {
        if (allowed.includes(item) && !unique.includes(item)) unique.push(item);
      });
      if (unique.length === 0) return null;
      const capped = unique.slice(0, limit);
      const coerced =
        typeof value === "string" || unique.length !== source.length || capped.length !== unique.length;
      return { value: capped, coerced };
    }
    case "file":
      return coerceFileList(question, value);
    default:
      return null;
  }
}

/**
 * 草稿容错恢复：
 * - 空 / 坏 JSON / schema 不兼容 → 全新答案，reason 说明原因；
 * - 题目被删除 → droppedIds；新增题目 → 空值；题型或选项变化 → coercedIds 或回落空值；
 * - 任何单题异常都不影响其余题目恢复。
 */
export function restoreDraft(raw: string | null | undefined, template: ApplyTemplate): RestoreResult {
  const fresh = (reason: RestoreReason): RestoreResult => ({
    answers: createAnswers(template),
    restoredIds: [],
    droppedIds: [],
    coercedIds: [],
    reason,
    savedAt: null,
  });

  if (raw === null || raw === undefined || raw === "") return fresh("empty");

  let envelope: DraftEnvelope;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return fresh("malformed");
    envelope = parsed as DraftEnvelope;
  } catch {
    return fresh("malformed");
  }

  if (envelope.schema !== DRAFT_SCHEMA_VERSION) return fresh("schema_unsupported");
  if (typeof envelope.templateId !== "string" || envelope.templateId !== template.templateId) {
    return fresh("template_mismatch");
  }
  const draftAnswers = envelope.answers;
  if (typeof draftAnswers !== "object" || draftAnswers === null || Array.isArray(draftAnswers)) {
    return fresh("malformed");
  }

  const restored: RestoreResult = {
    answers: {},
    restoredIds: [],
    droppedIds: [],
    coercedIds: [],
    reason: "restored",
    savedAt: typeof envelope.savedAt === "string" ? envelope.savedAt : null,
  };

  template.questions.forEach((question) => {
    const oldValue = (draftAnswers as Record<string, unknown>)[question.id];
    if (oldValue === undefined) {
      restored.answers[question.id] = defaultValueFor(question);
      return;
    }
    const converted = coerceAnswer(question, oldValue);
    if (converted === null) {
      restored.answers[question.id] = defaultValueFor(question);
      restored.droppedIds.push(question.id);
      return;
    }
    restored.answers[question.id] = converted.value;
    if (converted.coerced) restored.coercedIds.push(question.id);
    else restored.restoredIds.push(question.id);
  });

  const currentIds = new Set(template.questions.map((question) => question.id));
  Object.keys(draftAnswers).forEach((key) => {
    if (!currentIds.has(key)) restored.droppedIds.push(key);
  });

  return restored;
}
