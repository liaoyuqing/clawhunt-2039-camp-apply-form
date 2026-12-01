import type { ApplyTemplate, SubmissionStatus } from "../domain/types";

export interface DraftPayload {
  templateId: string;
  templateVersion: number;
  savedAt: string;
  answers: Record<string, unknown>;
}

export interface SubmitResult {
  submissionId: string;
  status: SubmissionStatus;
  submittedAt: string;
}

export interface TemplateQuery {
  /** 仅 mock/联调用：default 正常、expired 已截止。 */
  scenario?: string;
}

export interface ApplyApi {
  getTemplate: (query?: TemplateQuery) => Promise<ApplyTemplate>;
  putDraft: (payload: DraftPayload) => Promise<{ savedAt: string }>;
  submit: (payload: DraftPayload) => Promise<SubmitResult>;
  getSubmission: (submissionId: string) => Promise<SubmitResult>;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}
