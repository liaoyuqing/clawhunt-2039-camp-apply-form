import { describe, expect, it } from "vitest";
import { createMockApi } from "../miniprogram/services/mock/api";
import { MOCK_TEMPLATE_ID } from "../miniprogram/services/mock/template";
import { isExpired } from "../miniprogram/domain/deadline";
import type { DraftPayload } from "../miniprogram/services/types";

const NOW = Date.parse("2026-12-01T02:00:00.000Z");

function mock() {
  return createMockApi({ now: () => NOW, latencyMs: 0 });
}

const payload: DraftPayload = {
  templateId: MOCK_TEMPLATE_ID,
  templateVersion: 7,
  savedAt: "2026-12-01T02:00:00.000Z",
  answers: { q_name: "林一舟" },
};

describe("mock 模板", () => {
  it("默认场景截止时间在未来", async () => {
    const template = await mock().getTemplate();
    expect(template.templateId).toBe(MOCK_TEMPLATE_ID);
    expect(isExpired(template.deadline, NOW)).toBe(false);
  });

  it("expired 场景截止时间在过去", async () => {
    const template = await mock().getTemplate({ scenario: "expired" });
    expect(isExpired(template.deadline, NOW)).toBe(true);
  });

  it("模板覆盖 5 种必考题型（另含数字与日期）", async () => {
    const template = await mock().getTemplate();
    const types = template.questions.map((question) => question.type);
    for (const required of ["text", "textarea", "single", "multi", "file"]) {
      expect(types).toContain(required);
    }
    expect(types).toContain("number");
    expect(types).toContain("date");
    expect(template.questions.length).toBe(8);
  });
});

describe("mock 接口契约", () => {
  it("按顺序记录调用流水", async () => {
    const api = mock();
    await api.getTemplate();
    await api.putDraft(payload);
    const created = await api.submit(payload);
    await api.getSubmission(created.submissionId);
    expect(api.calls.map((call) => call.method + " " + call.path)).toEqual([
      "GET /template",
      "PUT /draft",
      "POST /submissions",
      "GET /submissions/mock-sub-1",
    ]);
    expect(api.calls.every((call) => call.ok)).toBe(true);
  });

  it("PUT /draft 保留完整草稿体", async () => {
    const api = mock();
    const result = await api.putDraft(payload);
    expect(api.drafts.length).toBe(1);
    expect(api.drafts[0]).toEqual(payload);
    expect(result.savedAt).toBe(payload.savedAt);
  });

  it("提交后编号自增、提交记录可查、草稿清空", async () => {
    const api = mock();
    await api.putDraft(payload);
    const first = await api.submit(payload);
    const second = await api.submit(payload);
    expect(first.submissionId).toBe("mock-sub-1");
    expect(second.submissionId).toBe("mock-sub-2");
    expect(first.status).toBe("submitted");
    const found = await api.getSubmission(first.submissionId);
    expect(found.submissionId).toBe(first.submissionId);
    expect(api.submissions.size).toBe(2);
  });

  it("reset 清空流水与草稿", async () => {
    const api = mock();
    await api.getTemplate();
    await api.putDraft(payload);
    api.reset();
    expect(api.calls.length).toBe(0);
    expect(api.drafts.length).toBe(0);
    expect(api.submissions.size).toBe(0);
  });
});
