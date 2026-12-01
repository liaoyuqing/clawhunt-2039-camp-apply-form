import { checkFileCandidate } from "./file-policy";
import type { AnswerValue, Answers, ApplyTemplate, FieldError, FileRef, Question, ValidationResult } from "./types";

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isBlankValue(value: AnswerValue | undefined | null): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/** 只接受十进制数字字面量，拒绝 "12abc" / "1e3" / 空串。 */
export function parseNumberText(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

/** 真实日历校验：2026-02-30 这种不存在的日期返回 false。 */
export function isValidDateText(text: string): boolean {
  const matched = DATE_RE.exec(text.trim());
  if (!matched) return false;
  const year = Number(matched[1]);
  const month = Number(matched[2]);
  const day = Number(matched[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

const REQUIRED_VERB: Partial<Record<Question["type"], string>> = {
  single: "请选择",
  multi: "请选择",
  file: "请上传",
};

export function validateQuestion(question: Question, value: AnswerValue | undefined, index: number): FieldError[] {
  const errors: FieldError[] = [];
  const fail = (code: string, message: string) => errors.push({ questionId: question.id, index, code, message });

  if (isBlankValue(value)) {
    if (question.required) {
      const verb = REQUIRED_VERB[question.type] ?? "请填写";
      fail("required", verb + "「" + question.title + "」");
    }
    return errors;
  }

  switch (question.type) {
    case "text":
    case "textarea": {
      const text = String(value);
      const limit = question.maxLength;
      if (limit !== undefined && text.length > limit) {
        fail("too_long", "最多 " + limit + " 字，当前 " + text.length + " 字");
      }
      break;
    }
    case "single": {
      const options = question.options ?? [];
      if (!options.some((option) => option.value === value)) {
        fail("option_changed", "选项已更新，请重新选择");
      }
      break;
    }
    case "multi": {
      const selected = Array.isArray(value) ? (value as string[]) : [];
      const allowed = (question.options ?? []).map((option) => option.value);
      if (selected.some((item) => !allowed.includes(item))) {
        fail("option_changed", "选项已更新，请重新选择");
      }
      if (question.maxSelect !== undefined && selected.length > question.maxSelect) {
        fail("too_many_selected", "最多选择 " + question.maxSelect + " 项");
      }
      break;
    }
    case "number": {
      const parsed = parseNumberText(String(value));
      if (parsed === null) {
        fail("not_number", "请输入数字");
        break;
      }
      if (question.min !== undefined && parsed < question.min) {
        fail("below_min", "不能小于 " + question.min);
      }
      if (question.max !== undefined && parsed > question.max) {
        fail("above_max", "不能大于 " + question.max);
      }
      break;
    }
    case "date": {
      const text = String(value).trim();
      if (!isValidDateText(text)) {
        fail("not_date", "请选择有效日期");
        break;
      }
      if (question.minDate !== undefined && text < question.minDate) {
        fail("below_min", "不能早于 " + question.minDate);
      }
      if (question.maxDate !== undefined && text > question.maxDate) {
        fail("above_max", "不能晚于 " + question.maxDate);
      }
      break;
    }
    case "file": {
      const files = Array.isArray(value) ? (value as FileRef[]) : [];
      const rule = question.attachment;
      if (!rule) break;
      if (files.length > rule.maxCount) {
        fail("too_many_files", "最多上传 " + rule.maxCount + " 个文件");
      }
      files.forEach((file, fileIndex) => {
        const reject = checkFileCandidate(rule, files.slice(0, fileIndex), {
          name: file.name,
          size: file.size,
        });
        if (reject) fail("file_" + reject.code, reject.message);
      });
      break;
    }
    default:
      break;
  }
  return errors;
}

/** 按模板顺序逐题校验；firstErrorId 即页面滚动目标。 */
export function validateAnswers(template: ApplyTemplate, answers: Answers): ValidationResult {
  const errors: FieldError[] = [];
  template.questions.forEach((question, index) => {
    errors.push(...validateQuestion(question, answers[question.id], index));
  });
  return { ok: errors.length === 0, errors, firstErrorId: errors.length > 0 ? errors[0].questionId : null };
}

export function errorsByQuestionId(errors: FieldError[]): Record<string, string> {
  const map: Record<string, string> = {};
  errors.forEach((error) => {
    if (!map[error.questionId]) map[error.questionId] = error.message;
  });
  return map;
}
