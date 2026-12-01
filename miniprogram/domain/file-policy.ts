import type { AttachmentRule, FileRef } from "./types";

export const MB = 1024 * 1024;

export interface PickedFile {
  name: string;
  size: number;
  /** 本地临时路径，仅用于 wx.uploadFile。 */
  path?: string;
}

export type FileRejectCode = "empty" | "bad_type" | "too_large" | "too_many" | "duplicate";

export interface FileReject {
  code: FileRejectCode;
  message: string;
}

export function inferExtension(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const dot = base.lastIndexOf(".");
  if (dot <= 0 || dot === base.length - 1) return "";
  return base.slice(dot + 1).toLowerCase();
}

export function formatSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes >= MB) return (bytes / MB).toFixed(1) + " MB";
  if (bytes >= 1024) return Math.round(bytes / 1024) + " KB";
  return bytes + " B";
}

function normalizeAccept(rule: AttachmentRule): string[] {
  return rule.accept.map((item) => item.toLowerCase().replace(/^\./, ""));
}

/**
 * 选中文件的准入判定（纯函数）。顺序固定为：空文件 → 类型 → 大小 → 数量 → 重复，
 * 任一不通过即拒绝，调用方据此提示且不把文件加入答案。
 */
export function checkFileCandidate(
  rule: AttachmentRule,
  existing: FileRef[],
  candidate: PickedFile,
): FileReject | null {
  if (!Number.isFinite(candidate.size) || candidate.size <= 0) {
    return { code: "empty", message: "文件为空，无法上传" };
  }
  const accept = normalizeAccept(rule);
  const ext = inferExtension(candidate.name);
  if (!accept.includes(ext)) {
    return {
      code: "bad_type",
      message: "仅支持 " + accept.join("/") + " 格式，当前文件为 " + (ext || "未知格式"),
    };
  }
  const maxBytes = rule.maxSizeMB * MB;
  if (candidate.size > maxBytes) {
    return {
      code: "too_large",
      message:
        "文件大小 " + formatSize(candidate.size) + "，超出单个上限 " + rule.maxSizeMB + " MB",
    };
  }
  if (existing.length >= rule.maxCount) {
    return { code: "too_many", message: "最多上传 " + rule.maxCount + " 个文件" };
  }
  const dup = existing.some((item) => item.name === candidate.name && item.size === candidate.size);
  if (dup) {
    return { code: "duplicate", message: "该文件已在附件列表中" };
  }
  return null;
}
