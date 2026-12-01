import { describe, expect, it } from "vitest";
import { parseDevOptions } from "../miniprogram/domain/dev-params";

describe("parseDevOptions", () => {
  it("空查询返回全部关闭的默认值", () => {
    expect(parseDevOptions({})).toEqual({ reset: false, fill: "", files: "", submit: false, scroll: 0, scenario: "" });
  });

  it("逗号分隔的多个入口可以组合", () => {
    const options = parseDevOptions({ dev: "reset,fill:partial,submit,scroll:620" });
    expect(options).toEqual({ reset: true, fill: "partial", files: "", submit: true, scroll: 620, scenario: "" });
  });

  it("fill 只接受 partial 与 full", () => {
    expect(parseDevOptions({ dev: "fill:partial" }).fill).toBe("partial");
    expect(parseDevOptions({ dev: "fill:full" }).fill).toBe("full");
    expect(parseDevOptions({ dev: "fill:half" }).fill).toBe("");
    expect(parseDevOptions({ dev: "fill" }).fill).toBe("");
  });

  it("files 只接受 oversize，其余忽略", () => {
    expect(parseDevOptions({ dev: "files:oversize" }).files).toBe("oversize");
    expect(parseDevOptions({ dev: "files:none" }).files).toBe("");
  });

  it("scroll 拒绝非数字与负数", () => {
    expect(parseDevOptions({ dev: "scroll:620" }).scroll).toBe(620);
    expect(parseDevOptions({ dev: "scroll:abc" }).scroll).toBe(0);
    expect(parseDevOptions({ dev: "scroll:-10" }).scroll).toBe(0);
    expect(parseDevOptions({ dev: "scroll:12.6" }).scroll).toBe(13);
  });

  it("未知 token 与空白不影响其它入口", () => {
    const options = parseDevOptions({ dev: " unknown , ,fill:full " });
    expect(options.fill).toBe("full");
    expect(options.submit).toBe(false);
  });

  it("兼容早期单参数写法", () => {
    const options = parseDevOptions({
      devReset: "1",
      devFill: "full",
      devFiles: "oversize",
      devAction: "submit",
      devScroll: "240",
    });
    expect(options).toEqual({ reset: true, fill: "full", files: "oversize", submit: true, scroll: 240, scenario: "" });
  });

  it("expired 与 scenario 都能切换模板场景", () => {
    expect(parseDevOptions({ dev: "expired,scroll:1900" }).scenario).toBe("expired");
    expect(parseDevOptions({ dev: "scenario:expired" }).scenario).toBe("expired");
    expect(parseDevOptions({ dev: "scenario:default" }).scenario).toBe("default");
  });

  it("dev 与单参数同时出现时单参数覆盖同名项", () => {
    const options = parseDevOptions({ dev: "fill:partial,scroll:600", devFill: "full", devScroll: "300" });
    expect(options.fill).toBe("full");
    expect(options.scroll).toBe(300);
  });
});
