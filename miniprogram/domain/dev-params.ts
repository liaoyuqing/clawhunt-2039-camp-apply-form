export type DevFillKind = "" | "partial" | "full";
export type DevFilesKind = "" | "oversize";

export interface DevOptions {
  /** 进入页面时清空本地草稿，便于固定顺序复跑。 */
  reset: boolean;
  /** 预填答案：partial 留空多选与附件，full 连附件一起填。 */
  fill: DevFillKind;
  /** 注入一个超限附件（25MB），走与真实选择器相同的校验入口。 */
  files: DevFilesKind;
  /** 进入后触发一次提交，走与按钮点击相同的 onSubmit。 */
  submit: boolean;
  /** 按像素滚动，仅用于截图取景。 */
  scroll: number;
  /** 模板场景：默认空串走正常模板，expired 走已截止模板。 */
  scenario: string;
}

const EMPTY: DevOptions = { reset: false, fill: "", files: "", submit: false, scroll: 0, scenario: "" };

/**
 * 联调参数解析（README 有说明）：
 * dev=reset,fill:partial,files:oversize,submit,scroll:620 —— 逗号分隔，避免 URL 里出现 &。
 * 同时兼容早期的单参数写法 devFill / devFiles / devAction / devScroll / devReset。
 */
export function parseDevOptions(query: Record<string, string | undefined>): DevOptions {
  const options: DevOptions = { ...EMPTY };
  const raw = typeof query.dev === "string" ? query.dev : "";
  raw
    .split(",")
    .map((token) => token.trim())
    .filter((token) => token !== "")
    .forEach((token) => {
      const [name, value = ""] = token.split(":");
      if (name === "reset") options.reset = true;
      else if (name === "submit") options.submit = true;
      else if (name === "fill" && (value === "partial" || value === "full")) options.fill = value;
      else if (name === "files" && value === "oversize") options.files = value;
      else if (name === "expired") options.scenario = "expired";
      else if (name === "scenario" && value !== "") options.scenario = value;
      else if (name === "scroll") {
        const pixels = Number(value);
        if (Number.isFinite(pixels) && pixels > 0) options.scroll = Math.round(pixels);
      }
    });

  if (query.devReset === "1") options.reset = true;
  if (query.devFill === "partial" || query.devFill === "full") options.fill = query.devFill;
  if (query.devFiles === "oversize") options.files = "oversize";
  if (query.devAction === "submit") options.submit = true;
  const legacyScroll = Number(typeof query.devScroll === "string" ? query.devScroll : "");
  if (Number.isFinite(legacyScroll) && legacyScroll > 0) options.scroll = Math.round(legacyScroll);

  return options;
}
