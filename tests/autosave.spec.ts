import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAutosave, DEFAULT_AUTOSAVE_INTERVAL_MS } from "../miniprogram/domain/autosave";
import type { SaveReason } from "../miniprogram/domain/autosave";

describe("createAutosave", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("默认间隔为 30 秒", () => {
    expect(DEFAULT_AUTOSAVE_INTERVAL_MS).toBe(30000);
  });

  it("无改动时定时器不落盘，有改动后每 30 秒落盘一次", () => {
    const reasons: SaveReason[] = [];
    const handle = createAutosave({
      now: () => 1000,
      save: (reason) => reasons.push(reason),
    });
    handle.start();
    vi.advanceTimersByTime(60000);
    expect(reasons.length).toBe(0);
    expect(handle.tickCount()).toBe(2);

    handle.markDirty();
    vi.advanceTimersByTime(30000);
    expect(reasons).toEqual(["timer"]);
    expect(handle.isDirty()).toBe(false);

    vi.advanceTimersByTime(30000);
    expect(reasons.length).toBe(1);
    handle.stop();
  });

  it("切页时无条件保存一次", () => {
    const reasons: SaveReason[] = [];
    const handle = createAutosave({ now: () => 2000, save: (reason) => reasons.push(reason) });
    handle.start();
    expect(handle.flush("hide")).toBe(true);
    expect(reasons).toEqual(["hide"]);
    expect(handle.saveCount()).toBe(1);
    expect(handle.lastSavedAt()).toBe(2000);
    handle.stop();
  });

  it("stop 之后定时器不再触发", () => {
    const reasons: SaveReason[] = [];
    const handle = createAutosave({ now: () => 0, save: (reason) => reasons.push(reason) });
    handle.start();
    handle.markDirty();
    handle.stop();
    vi.advanceTimersByTime(120000);
    expect(reasons.length).toBe(0);
  });

  it("重复 start 不会叠加多个定时器", () => {
    const reasons: SaveReason[] = [];
    const handle = createAutosave({ now: () => 0, save: (reason) => reasons.push(reason) });
    handle.start();
    handle.start();
    handle.markDirty();
    vi.advanceTimersByTime(30000);
    expect(reasons.length).toBe(1);
    expect(handle.tickCount()).toBe(1);
    handle.stop();
  });
});
