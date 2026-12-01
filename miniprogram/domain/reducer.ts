import { checkFileCandidate, inferExtension } from "./file-policy";
import type { PickedFile, FileReject } from "./file-policy";
import type { Answers, ApplyTemplate, FileRef, Question } from "./types";

export function defaultValueFor(question: Question): string | string[] | FileRef[] {
  if (question.type === "multi") return [];
  if (question.type === "file") return [];
  return "";
}

export function createAnswers(template: ApplyTemplate): Answers {
  const answers: Answers = {};
  template.questions.forEach((question) => {
    answers[question.id] = defaultValueFor(question);
  });
  return answers;
}

/** 浅拷贝容器 + 逐个复制数组值，避免页面 setData 复用到同一引用。 */
export function cloneAnswers(answers: Answers): Answers {
  const next: Answers = {};
  Object.keys(answers).forEach((key) => {
    const value = answers[key];
    next[key] = Array.isArray(value) ? (value.slice() as string[] | FileRef[]) : value;
  });
  return next;
}

export function setAnswer(answers: Answers, questionId: string, value: string | string[] | FileRef[]): Answers {
  const next = cloneAnswers(answers);
  next[questionId] = value;
  return next;
}

/** 文本类输入：按 maxLength 截断并去掉首尾空白之外的原样保留（中间空格保留）。 */
export function normalizeTextInput(question: Question, text: string): string {
  const limit = question.maxLength;
  if (limit !== undefined && text.length > limit) return text.slice(0, limit);
  return text;
}

/** 多选：丢掉不在选项内的值、去重、按 maxSelect 截断（后选优先保留）。 */
export function normalizeMultiSelection(question: Question, selected: string[]): string[] {
  const allowed = (question.options ?? []).map((option) => option.value);
  const unique: string[] = [];
  selected.forEach((item) => {
    if (allowed.includes(item) && !unique.includes(item)) unique.push(item);
  });
  const limit = question.maxSelect;
  if (limit !== undefined && unique.length > limit) return unique.slice(0, limit);
  return unique;
}

export function toggleMultiSelection(question: Question, current: string[], optionValue: string): string[] {
  const next = current.includes(optionValue)
    ? current.filter((item) => item !== optionValue)
    : [...current, optionValue];
  return normalizeMultiSelection(question, next);
}

export interface AddFilesResult {
  files: FileRef[];
  rejected: FileReject[];
}

export interface AddFilesOptions {
  /** 模拟上传进度回调注入用，默认从 0 开始。 */
  idSeed?: string;
}

/** 追加选中的文件：逐个走 checkFileCandidate，被拒的不进入答案，保证「提示但不上传」。 */
export function addPickedFiles(
  question: Question,
  existing: FileRef[],
  picked: PickedFile[],
  options: AddFilesOptions = {},
): AddFilesResult {
  const rule = question.attachment;
  const files = [...existing];
  const rejected: FileReject[] = [];
  if (!rule) return { files, rejected };
  picked.forEach((candidate, index) => {
    const reject = checkFileCandidate(rule, files, candidate);
    if (reject) {
      rejected.push(reject);
      return;
    }
    files.push({
      id: (options.idSeed ?? "f") + "-" + (files.length + 1) + "-" + index,
      name: candidate.name,
      size: candidate.size,
      ext: inferExtension(candidate.name),
      status: "uploading",
      progress: 0,
    });
  });
  return { files, rejected };
}

export function removeFileById(files: FileRef[], fileId: string): FileRef[] {
  return files.filter((file) => file.id !== fileId);
}

export function setFileProgress(files: FileRef[], fileId: string, progress: number): FileRef[] {
  const bounded = Math.max(0, Math.min(100, Math.round(progress)));
  return files.map((file) =>
    file.id === fileId
      ? { ...file, progress: bounded, status: bounded >= 100 ? ("done" as const) : file.status }
      : file,
  );
}

export function markFileFailed(files: FileRef[], fileId: string): FileRef[] {
  return files.map((file) => (file.id === fileId ? { ...file, status: "failed" as const } : file));
}

export function answeredCount(template: ApplyTemplate, answers: Answers): number {
  return template.questions.filter((question) => {
    const value = answers[question.id];
    if (Array.isArray(value)) return value.length > 0;
    return typeof value === "string" && value.trim() !== "";
  }).length;
}

export function completionRatio(template: ApplyTemplate, answers: Answers): number {
  if (template.questions.length === 0) return 0;
  return Math.round((answeredCount(template, answers) / template.questions.length) * 100);
}
