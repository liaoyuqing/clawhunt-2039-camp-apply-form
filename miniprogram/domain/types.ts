/** 题型：需求要求的 5 种（text/textarea/single/multi/file）+ 数字、日期两种扩展。 */
export type QuestionType =
  | "text"
  | "textarea"
  | "single"
  | "multi"
  | "file"
  | "number"
  | "date";

export const QUESTION_TYPES: readonly QuestionType[] = [
  "text",
  "textarea",
  "single",
  "multi",
  "file",
  "number",
  "date",
];

export interface QuestionOption {
  value: string;
  label: string;
}

export interface AttachmentRule {
  /** 单个文件大小上限（MB）。 */
  maxSizeMB: number;
  /** 单题最多文件数。 */
  maxCount: number;
  /** 允许的扩展名，小写、不带点。 */
  accept: string[];
}

export interface Question {
  id: string;
  type: QuestionType;
  title: string;
  required: boolean;
  placeholder?: string;
  help?: string;
  /** text/textarea 的最大字数。 */
  maxLength?: number;
  /** multi 的最多可选项数。 */
  maxSelect?: number;
  /** number 的取值范围。 */
  min?: number;
  max?: number;
  /** date 的可选范围（YYYY-MM-DD，含端点）。 */
  minDate?: string;
  maxDate?: string;
  options?: QuestionOption[];
  attachment?: AttachmentRule;
}

export interface ApplyTemplate {
  templateId: string;
  version: number;
  title: string;
  notice: string;
  /** ISO 8601，申请截止时间。 */
  deadline: string;
  questions: Question[];
}

export type SubmissionStatus = "submitted" | "screening" | "interview" | "admitted" | "rejected";

export type FileStatus = "uploading" | "done" | "failed";

export interface FileRef {
  id: string;
  name: string;
  size: number;
  ext: string;
  status: FileStatus;
  /** 0-100。 */
  progress: number;
}

export type AnswerValue = string | string[] | FileRef[];
export type Answers = Record<string, AnswerValue>;

export interface FieldError {
  questionId: string;
  /** 题目在模板中的序号，从 0 开始。 */
  index: number;
  code: string;
  message: string;
}

export interface ValidationResult {
  ok: boolean;
  errors: FieldError[];
  firstErrorId: string | null;
}

export const DEFAULT_ATTACHMENT_RULE: AttachmentRule = Object.freeze({
  maxSizeMB: 20,
  maxCount: 5,
  accept: Object.freeze(["pdf", "jpg", "png", "pptx"]) as unknown as string[],
}) as AttachmentRule;

export const DEFAULT_MAX_LENGTH = { text: 60, textarea: 500 } as const;
