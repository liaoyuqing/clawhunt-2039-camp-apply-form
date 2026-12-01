const SHANGHAI_OFFSET_MINUTES = 480;
const CST_OFFSET_MS = 8 * 60 * 60 * 1000;

/** 生成东八区某个自然日指定时刻的 ISO 时间，offsetDays 可为负。 */
export function cstDeadline(nowMs: number, offsetDays: number, hour = 18): string {
  const shifted = new Date(nowMs + CST_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth();
  const day = shifted.getUTCDate() + offsetDays;
  const utc = Date.UTC(year, month, day, hour, 0, 0) - CST_OFFSET_MS;
  return new Date(utc).toISOString();
}

/** 东八区「今天 + offsetDays」的日期串（YYYY-MM-DD），供日期题 min/max 使用。 */
export function cstDateOnly(nowMs: number, offsetDays: number): string {
  const shifted = new Date(nowMs + CST_OFFSET_MS + offsetDays * 86400000);
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  return shifted.getUTCFullYear() + "-" + month + "-" + day;
}

/** 截止判定：到达截止时刻即视为已截止（含等号），保证边界可复现。 */
export function isExpired(deadlineIso: string, now: number): boolean {
  const deadline = Date.parse(deadlineIso);
  if (Number.isNaN(deadline)) return false;
  return now >= deadline;
}

function pad(value: number): string {
  return value < 10 ? "0" + value : String(value);
}

/** 按东八区固定换算，避免运行环境时区影响展示与测试。 */
export function formatDateTime(iso: string, offsetMinutes: number = SHANGHAI_OFFSET_MINUTES): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return "";
  const shifted = new Date(ts + offsetMinutes * 60 * 1000);
  return (
    shifted.getUTCFullYear() +
    "-" +
    pad(shifted.getUTCMonth() + 1) +
    "-" +
    pad(shifted.getUTCDate()) +
    " " +
    pad(shifted.getUTCHours()) +
    ":" +
    pad(shifted.getUTCMinutes())
  );
}

export interface Countdown {
  expired: boolean;
  days: number;
  hours: number;
  minutes: number;
}

export function countdown(deadlineIso: string, now: number): Countdown {
  const deadline = Date.parse(deadlineIso);
  if (Number.isNaN(deadline) || now >= deadline) {
    return { expired: true, days: 0, hours: 0, minutes: 0 };
  }
  const remain = deadline - now;
  const minutes = Math.floor(remain / 60000);
  return {
    expired: false,
    days: Math.floor(minutes / 1440),
    hours: Math.floor((minutes % 1440) / 60),
    minutes: minutes % 60,
  };
}

export function formatCountdown(value: Countdown): string {
  if (value.expired) return "申请已截止";
  if (value.days > 0) return "剩余 " + value.days + " 天 " + value.hours + " 小时";
  if (value.hours > 0) return "剩余 " + value.hours + " 小时 " + value.minutes + " 分钟";
  return "剩余 " + value.minutes + " 分钟";
}
