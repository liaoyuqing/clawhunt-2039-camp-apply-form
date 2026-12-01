import { describe, expect, it } from "vitest";
import { checkFileCandidate, formatSize, inferExtension, MB } from "../miniprogram/domain/file-policy";
import type { AttachmentRule, FileRef } from "../miniprogram/domain/types";

const rule: AttachmentRule = { maxSizeMB: 20, maxCount: 5, accept: ["pdf", "jpg", "png", "pptx"] };

function fileRef(name: string, size: number): FileRef {
  return { id: name, name, size, ext: inferExtension(name), status: "done", progress: 100 };
}

describe("inferExtension", () => {
  it("大小写归一化并去掉路径", () => {
    expect(inferExtension("商业计划书.PDF")).toBe("pdf");
    expect(inferExtension("C:/tmp/演示.pptx")).toBe("pptx");
    expect(inferExtension("无扩展名")).toBe("");
    expect(inferExtension("结尾是点.")).toBe("");
  });
});

describe("formatSize", () => {
  it("按 MB / KB / B 展示", () => {
    expect(formatSize(25 * MB)).toBe("25.0 MB");
    expect(formatSize(1.5 * MB)).toBe("1.5 MB");
    expect(formatSize(2048)).toBe("2 KB");
    expect(formatSize(0)).toBe("0 B");
  });
});

describe("checkFileCandidate", () => {
  it("25MB 的 pdf 被判定超出大小并给出实测值", () => {
    const reject = checkFileCandidate(rule, [], { name: "计划书.pdf", size: 25 * MB });
    expect(reject).not.toBeNull();
    expect(reject?.code).toBe("too_large");
    expect(reject?.message).toContain("25.0 MB");
    expect(reject?.message).toContain("20 MB");
  });

  it("恰好 20MB 允许通过，超过 1 字节则拒绝", () => {
    expect(checkFileCandidate(rule, [], { name: "刚好.pdf", size: 20 * MB })).toBeNull();
    const reject = checkFileCandidate(rule, [], { name: "多一字节.pdf", size: 20 * MB + 1 });
    expect(reject?.code).toBe("too_large");
  });

  it("非白名单扩展名被拒绝", () => {
    const reject = checkFileCandidate(rule, [], { name: "说明.txt", size: 1024 });
    expect(reject?.code).toBe("bad_type");
    expect(reject?.message).toContain("pdf/jpg/png/pptx");
  });

  it("已满 5 个时继续添加被拒绝", () => {
    const existing = [1, 2, 3, 4, 5].map((index) => fileRef("f" + index + ".pdf", 1024));
    const reject = checkFileCandidate(rule, existing, { name: "f6.pdf", size: 1024 });
    expect(reject?.code).toBe("too_many");
    expect(reject?.message).toContain("最多上传 5 个文件");
  });

  it("同名同大小的重复文件被拒绝", () => {
    const existing = [fileRef("计划书.pdf", 2048)];
    const reject = checkFileCandidate(rule, existing, { name: "计划书.pdf", size: 2048 });
    expect(reject?.code).toBe("duplicate");
  });

  it("空文件被拒绝", () => {
    const reject = checkFileCandidate(rule, [], { name: "空.pdf", size: 0 });
    expect(reject?.code).toBe("empty");
  });
});
