import { normalizeTemplate } from "../domain/template";
import type { ApplyTemplate } from "../domain/types";
import { ApiError } from "./types";
import type { ApplyApi, DraftPayload, SubmitResult, TemplateQuery } from "./types";

export interface HttpRequestOptions {
  url: string;
  method: "GET" | "PUT" | "POST";
  data?: unknown;
  header: Record<string, string>;
}

export interface HttpResponse {
  statusCode: number;
  data: unknown;
}

export type HttpRequest = (options: HttpRequestOptions) => Promise<HttpResponse>;

export function joinUrl(baseUrl: string, path: string): string {
  const base = baseUrl.replace(/\/+$/, "");
  const suffix = path.startsWith("/") ? path : "/" + path;
  return base + suffix;
}

function ensureOk(response: HttpResponse, path: string): unknown {
  if (response.statusCode >= 200 && response.statusCode < 300) return response.data;
  const body = response.data;
  const code =
    typeof body === "object" && body !== null && typeof (body as { code?: unknown }).code === "string"
      ? String((body as { code?: string }).code)
      : "http_" + response.statusCode;
  throw new ApiError(response.statusCode, code, path + " 返回 " + response.statusCode);
}

/** 真实接口适配：契约与 mock 完全一致，切换只改 API_BASE_URL。 */
export function createHttpApi(baseUrl: string, request: HttpRequest): ApplyApi {
  const call = async (path: string, method: HttpRequestOptions["method"], data?: unknown): Promise<unknown> => {
    const response = await request({
      url: joinUrl(baseUrl, path),
      method,
      data,
      header: { "content-type": "application/json" },
    });
    return ensureOk(response, path);
  };

  return {
    async getTemplate(query: TemplateQuery = {}): Promise<ApplyTemplate> {
      const suffix = query.scenario ? "/template?scenario=" + encodeURIComponent(query.scenario) : "/template";
      return normalizeTemplate(await call(suffix, "GET"));
    },
    async putDraft(payload: DraftPayload): Promise<{ savedAt: string }> {
      const data = (await call("/draft", "PUT", payload)) as { savedAt?: string };
      return { savedAt: data?.savedAt ?? payload.savedAt };
    },
    async submit(payload: DraftPayload): Promise<SubmitResult> {
      return (await call("/submissions", "POST", payload)) as SubmitResult;
    },
    async getSubmission(submissionId: string): Promise<SubmitResult> {
      return (await call("/submissions/" + encodeURIComponent(submissionId), "GET")) as SubmitResult;
    },
  };
}
