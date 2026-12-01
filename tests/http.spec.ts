import { describe, expect, it } from "vitest";
import { createHttpApi, joinUrl } from "../miniprogram/services/http";
import type { HttpRequest, HttpResponse, HttpRequestOptions } from "../miniprogram/services/http";
import { ApiError } from "../miniprogram/services/types";
import type { DraftPayload } from "../miniprogram/services/types";
import { createMockTemplate } from "../miniprogram/services/mock/template";

const BASE = "https://example.test/api";
const NOW = Date.parse("2026-12-01T02:00:00.000Z");

function setup(handler: (options: HttpRequestOptions) => HttpResponse) {
  const seen: HttpRequestOptions[] = [];
  const request: HttpRequest = async (options) => {
    seen.push(options);
    return handler(options);
  };
  return { api: createHttpApi(BASE, request), seen };
}

const payload: DraftPayload = {
  templateId: "tpl-bootcamp-2026-autumn",
  templateVersion: 7,
  savedAt: "2026-12-01T02:00:00.000Z",
  answers: { q_name: "林一舟" },
};

describe("joinUrl", () => {
  it("拼接时去掉重复斜杠", () => {
    expect(joinUrl("https://example.test/api", "/template")).toBe("https://example.test/api/template");
    expect(joinUrl("https://example.test/api/", "/draft")).toBe("https://example.test/api/draft");
    expect(joinUrl("https://example.test/api", "submissions")).toBe("https://example.test/api/submissions");
  });
});

describe("createHttpApi 契约", () => {
  it("GET /template 带上 scenario 并规范化返回", async () => {
    const raw = createMockTemplate({ nowMs: NOW });
    const { api, seen } = setup(() => ({ statusCode: 200, data: raw }));
    const template = await api.getTemplate({ scenario: "expired" });
    expect(seen[0].url).toBe(BASE + "/template?scenario=expired");
    expect(seen[0].method).toBe("GET");
    expect(seen[0].header["content-type"]).toBe("application/json");
    expect(template.questions.length).toBe(8);
  });

  it("无 scenario 时不带查询串", async () => {
    const raw = createMockTemplate({ nowMs: NOW });
    const { api, seen } = setup(() => ({ statusCode: 200, data: raw }));
    await api.getTemplate();
    expect(seen[0].url).toBe(BASE + "/template");
  });

  it("PUT /draft 提交草稿体并回传服务端时间", async () => {
    const { api, seen } = setup(() => ({ statusCode: 200, data: { savedAt: "2026-12-01T02:00:05.000Z" } }));
    const result = await api.putDraft(payload);
    expect(seen[0].method).toBe("PUT");
    expect(seen[0].url).toBe(BASE + "/draft");
    expect(seen[0].data).toEqual(payload);
    expect(result.savedAt).toBe("2026-12-01T02:00:05.000Z");
  });

  it("服务端未回时间时回落到本地时间", async () => {
    const { api } = setup(() => ({ statusCode: 204, data: null }));
    const result = await api.putDraft(payload);
    expect(result.savedAt).toBe(payload.savedAt);
  });

  it("POST /submissions 与 GET /submissions/{id} 走各自路径", async () => {
    const { api, seen } = setup((options) =>
      options.method === "POST"
        ? { statusCode: 200, data: { submissionId: "mock-sub-1", status: "submitted", submittedAt: payload.savedAt } }
        : { statusCode: 200, data: { submissionId: "a/b", status: "interview", submittedAt: payload.savedAt } },
    );
    const created = await api.submit(payload);
    expect(seen[0].method).toBe("POST");
    expect(seen[0].url).toBe(BASE + "/submissions");
    expect(created.submissionId).toBe("mock-sub-1");

    const found = await api.getSubmission("a/b");
    expect(seen[1].method).toBe("GET");
    expect(seen[1].url).toBe(BASE + "/submissions/a%2Fb");
    expect(found.status).toBe("interview");
  });
});

describe("错误处理", () => {
  it("非 2xx 抛 ApiError 并带上状态码", async () => {
    const { api } = setup(() => ({ statusCode: 500, data: { message: "boom" } }));
    await expect(api.getTemplate()).rejects.toBeInstanceOf(ApiError);
    await expect(api.getTemplate()).rejects.toMatchObject({ status: 500, code: "http_500" });
  });

  it("业务错误码优先于 http 状态码", async () => {
    const { api } = setup(() => ({ statusCode: 409, data: { code: "draft_closed" } }));
    await expect(api.putDraft(payload)).rejects.toMatchObject({ status: 409, code: "draft_closed" });
  });

  it("422 时提交同样抛出，页面可据此停留", async () => {
    const { api } = setup(() => ({ statusCode: 422, data: null }));
    await expect(api.submit(payload)).rejects.toMatchObject({ code: "http_422" });
  });
});
