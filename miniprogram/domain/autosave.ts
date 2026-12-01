export type SaveReason = "timer" | "hide" | "unload" | "manual";

export interface AutosaveOptions {
  /** 默认 30000ms，对应「每 30 秒自动保存草稿」。 */
  intervalMs?: number;
  now: () => number;
  save: (reason: SaveReason) => void;
}

export interface AutosaveHandle {
  start: () => void;
  stop: () => void;
  markDirty: () => void;
  isDirty: () => boolean;
  /** 无条件保存一次（切页/卸载/手动），返回是否真的执行了保存。 */
  flush: (reason: SaveReason) => boolean;
  tickCount: () => number;
  saveCount: () => number;
  lastSavedAt: () => number | null;
}

/**
 * 30 秒自动保存调度器（不依赖 wx，可用假定时器单测）：
 * 定时器只在「有改动」时落盘，页面切走/卸载时无条件落盘一次。
 */
export const DEFAULT_AUTOSAVE_INTERVAL_MS = 30000;

export function createAutosave(options: AutosaveOptions): AutosaveHandle {
  const intervalMs = options.intervalMs ?? DEFAULT_AUTOSAVE_INTERVAL_MS;
  let timer: ReturnType<typeof setInterval> | null = null;
  let dirty = false;
  let ticks = 0;
  let saves = 0;
  let lastSaved: number | null = null;

  const stop = () => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };

  const flush = (reason: SaveReason): boolean => {
    options.save(reason);
    dirty = false;
    saves += 1;
    lastSaved = options.now();
    return true;
  };

  return {
    start: () => {
      stop();
      timer = setInterval(() => {
        ticks += 1;
        if (!dirty) return;
        flush("timer");
      }, intervalMs);
    },
    stop,
    markDirty: () => {
      dirty = true;
    },
    isDirty: () => dirty,
    flush,
    tickCount: () => ticks,
    saveCount: () => saves,
    lastSavedAt: () => lastSaved,
  };
}
