import { normalizeTemplate } from "../../domain/template";
import type { ApplyTemplate, SubmissionStatus } from "../../domain/types";
import type { ApplyApi, DraftPayload, SubmitResult, TemplateQuery } from "../types";
import { createMockTemplate } from "./template";

export interface MockCall {
  method: string;
  path: string;
  at: string;
  ok: boolean;
}

export interface MockApiOptions {
  now?: () => number;
  latencyMs?: number;
}

export interface MockApi extends ApplyApi {
  /** 调用流水，便于页面/证据核对走的是真实接口契约。 */
  calls: MockCall[];
  drafts: DraftPayload[];
  submissions: Map<string, SubmitResult>;
  reset: () => void;
}

function delay(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 内置 mock 服务：满足 GET /template、PUT /draft、POST /submissions、GET /submissions/{id} 契约。 */
export function createMockApi(options: MockApiOptions = {}): MockApi {
  const now = options.now ?? (() => Date.now());
  const latencyMs = options.latencyMs ?? 120;
  const calls: MockCall[] = [];
  const drafts: DraftPayload[] = [];
  const submissions = new Map<string, SubmitResult>();
  let seq = 0;

  const record = (method: string, path: string, ok = true) => {
    calls.push({ method, path, at: new Date(now()).toISOString(), ok });
  };

  const api: MockApi = {
    calls,
    drafts,
    submissions,
    reset: () => {
      calls.length = 0;
      drafts.length = 0;
      submissions.clear();
      seq = 0;
    },
    async getTemplate(query: TemplateQuery = {}): Promise<ApplyTemplate> {
      record("GET", "/template");
      await delay(latencyMs);
      return normalizeTemplate(createMockTemplate({ nowMs: now(), scenario: query.scenario }));
    },
    async putDraft(payload: DraftPayload): Promise<{ savedAt: string }> {
      record("PUT", "/draft");
      await delay(Math.round(latencyMs / 3));
      drafts.push(payload);
      return { savedAt: payload.savedAt };
    },
    async submit(payload: DraftPayload): Promise<SubmitResult> {
      record("POST", "/submissions");
      await delay(latencyMs);
      seq += 1;
      const result: SubmitResult = {
        submissionId: "mock-sub-" + seq,
        status: "submitted",
        submittedAt: new Date(now()).toISOString(),
      };
      submissions.set(result.submissionId, result);
      drafts.length = 0;
      void payload;
      return result;
    },
    async getSubmission(submissionId: string): Promise<SubmitResult> {
      record("GET", "/submissions/" + submissionId);
      await delay(Math.round(latencyMs / 3));
      const found = submissions.get(submissionId);
      if (found) return found;
      const fallback: SubmitResult = {
        submissionId,
        status: "submitted" as SubmissionStatus,
        submittedAt: new Date(now()).toISOString(),
      };
      submissions.set(submissionId, fallback);
      return fallback;
    },
  };
  return api;
}

const sharedMock = createMockApi();

export function getMockApi(): MockApi {
  return sharedMock;
}
