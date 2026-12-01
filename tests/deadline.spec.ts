import { describe, expect, it } from "vitest";
import { countdown, cstDateOnly, cstDeadline, formatCountdown, formatDateTime, isExpired } from "../miniprogram/domain/deadline";

const DEADLINE = "2026-12-20T10:00:00.000Z";

describe("isExpired", () => {
  it("到达截止时刻即视为已截止（含边界）", () => {
    const deadlineTs = Date.parse(DEADLINE);
    expect(isExpired(DEADLINE, deadlineTs - 1)).toBe(false);
    expect(isExpired(DEADLINE, deadlineTs)).toBe(true);
    expect(isExpired(DEADLINE, deadlineTs + 60_000)).toBe(true);
  });

  it("非法截止时间不判为已截止", () => {
    expect(isExpired("not-a-date", Date.now())).toBe(false);
  });
});

describe("formatDateTime", () => {
  it("按东八区展示，不受运行环境时区影响", () => {
    expect(formatDateTime(DEADLINE)).toBe("2026-12-20 18:00");
    expect(formatDateTime("2026-12-20T16:05:00.000Z")).toBe("2026-12-21 00:05");
    expect(formatDateTime("bad")).toBe("");
  });
});

describe("countdown", () => {
  it("按天/小时/分钟拆分剩余时间", () => {
    const deadlineTs = Date.parse(DEADLINE);
    const value = countdown(DEADLINE, deadlineTs - (2 * 86400 + 3 * 3600 + 5 * 60) * 1000);
    expect(value).toEqual({ expired: false, days: 2, hours: 3, minutes: 5 });
    expect(formatCountdown(value)).toBe("剩余 2 天 3 小时");
  });

  it("不足一天时展示小时与分钟", () => {
    const deadlineTs = Date.parse(DEADLINE);
    const value = countdown(DEADLINE, deadlineTs - (3 * 3600 + 20 * 60) * 1000);
    expect(formatCountdown(value)).toBe("剩余 3 小时 20 分钟");
  });

  it("截止后返回申请已截止文案", () => {
    const value = countdown(DEADLINE, Date.parse(DEADLINE));
    expect(value.expired).toBe(true);
    expect(formatCountdown(value)).toBe("申请已截止");
  });
});

describe("东八区日期辅助", () => {
  it("cstDateOnly 跨日按东八区计算", () => {
    const nowMs = Date.parse("2026-12-01T20:00:00.000Z");
    expect(cstDateOnly(nowMs, 0)).toBe("2026-12-02");
    expect(cstDateOnly(nowMs, 1)).toBe("2026-12-03");
  });

  it("cstDeadline 生成东八区 18:00 的 UTC 表示", () => {
    const nowMs = Date.parse("2026-12-01T02:00:00.000Z");
    expect(cstDeadline(nowMs, 14)).toBe("2026-12-15T10:00:00.000Z");
    expect(cstDeadline(nowMs, -3)).toBe("2026-11-28T10:00:00.000Z");
  });
});
