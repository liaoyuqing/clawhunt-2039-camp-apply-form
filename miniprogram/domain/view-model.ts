import { formatSize } from "./file-policy";
import type { ApplyTemplate, Answers, FileRef, QuestionOption, QuestionType } from "./types";

export interface FileView {
  id: string;
  name: string;
  sizeText: string;
  ext: string;
  status: string;
  progress: number;
  progressText: string;
}

export const TYPE_LABELS: Record<QuestionType, string> = {
  text: "文本",
  textarea: "多行文本",
  single: "单选",
  multi: "多选",
  file: "附件",
  number: "数字",
  date: "日期",
};

export interface FieldView {
  id: string;
  index: number;
  typeLabel: string;
  ordinal: string;
  type: QuestionType;
  title: string;
  required: boolean;
  placeholder: string;
  help: string;
  maxLength: number;
  maxSelect: number;
  options: QuestionOption[];
  acceptText: string;
  dateMin: string;
  dateMax: string;
  maxSizeMB: number;
  maxCount: number;
  error: string;
  disabled: boolean;
  text: string;
  selections: string[];
  files: FileView[];
  charCount: number;
  charLimit: number;
  charText: string;
  anchorId: string;
}

function toFileViews(files: FileRef[]): FileView[] {
  return files.map((file) => ({
    id: file.id,
    name: file.name,
    sizeText: formatSize(file.size),
    ext: file.ext,
    status: file.status,
    progress: file.progress,
    progressText: file.status === "done" ? "已上传" : file.status === "failed" ? "上传失败" : file.progress + "%",
  }));
}

/** 把 (模板 + 答案 + 错误) 投影成 WXML 直接可渲染的字段数组，页面不再做任何题型判断。 */
export function buildFieldViews(
  template: ApplyTemplate,
  answers: Answers,
  errors: Record<string, string>,
  disabled: boolean,
): FieldView[] {
  return template.questions.map((question, index) => {
    const value = answers[question.id];
    const text = typeof value === "string" ? value : "";
    const selections = Array.isArray(value)
      ? question.type === "file"
        ? []
        : (value as string[])
      : [];
    const files = Array.isArray(value) && question.type === "file" ? (value as FileRef[]) : [];
    const charLimit = question.type === "textarea" || question.type === "text" ? question.maxLength ?? 0 : 0;
    return {
      id: question.id,
      index,
      ordinal: String(index + 1),
      typeLabel: TYPE_LABELS[question.type],
      type: question.type,
      title: question.title,
      required: question.required,
      placeholder: question.placeholder ?? "",
      help: question.help ?? "",
      maxLength: question.maxLength ?? 0,
      maxSelect: question.maxSelect ?? 0,
      options: question.options ?? [],
      acceptText: (question.attachment?.accept ?? []).join("、"),
      dateMin: question.minDate ?? "",
      dateMax: question.maxDate ?? "",
      maxSizeMB: question.attachment?.maxSizeMB ?? 0,
      maxCount: question.attachment?.maxCount ?? 0,
      error: errors[question.id] ?? "",
      disabled,
      text,
      selections,
      files: toFileViews(files),
      charCount: text.length,
      charLimit,
      charText: charLimit > 0 ? text.length + "/" + charLimit : "",
      anchorId: "q-" + question.id,
    };
  });
}

export function buildErrorMap(errors: { questionId: string; message: string }[]): Record<string, string> {
  const map: Record<string, string> = {};
  errors.forEach((error) => {
    if (!map[error.questionId]) map[error.questionId] = error.message;
  });
  return map;
}
