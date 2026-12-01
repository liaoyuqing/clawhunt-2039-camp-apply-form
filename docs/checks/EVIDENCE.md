# 验收证据说明

本目录是 2039 单的机读证据。台账 `ac-states.log` 的每行格式固定为：

```
AC编号|状态项|期望值|实测值|证据文件
```

`npm run evidence`（`scripts/check-evidence.mjs`）会校验：字段数、AC 编号、期望值与实测值是否一致、证据文件是否存在、4 条验收标准是否各有 ≥2 条证据、5 种题型截图是否齐备、台账里的用例数与 `tests/*.spec.ts` 实际 `it()` 数量是否一致、仓库文本是否命中禁词。解析与校验函数在 `scripts/evidence-lib.mjs`，本身有 13 个单测（含字段数不足、期望实测不一致、AC 编号非法、证据文件缺失、计数不一致、禁词命中等反向对照）。

## 截图（`screenshots/`，微信开发者工具模拟器实拍）

| 文件 | 页面状态 | 关键可见内容 |
| --- | --- | --- |
| `01-apply-default.jpg` | `dev=reset` 空表 | 须知、截止 `2026-12-15 18:00`、倒计时、已填写 0/8；第 1 题文本、第 2 题文本 |
| `02-apply-scroll-620.jpg` | `dev=scroll:620` | 第 3 题多行文本（0/200 计数）、第 4 题单选、第 5 题多选（已选 0/3）|
| `03-apply-scroll-1240.jpg` | `dev=scroll:1240` | 第 5 题多选、第 6 题数字、第 7 题日期、第 8 题附件（支持 pdf/jpg/png/pptx，单个 ≤20MB，最多 5 个）、提交按钮 |
| `04-apply-partial-filled.jpg` | `dev=fill:partial` | 已填写 6/8、75%、答案落值（林一舟 / 青禾空间服务（演示）/ 简介 …）|
| `05-apply-draft-restored.jpg` | 重新进入（无 dev 参数）| 「已恢复草稿：可用 6 项，兼容转换 0 项，丢弃 2 项」、已填写 6/8、答案回填 |
| `06-apply-submit-scroll-error.jpg` | `dev=fill:partial,submit` | 页面已滚动到第 5 题；红框 + 「请选择「希望对接的资源（最多 3 项）」」|
| `07-apply-oversize-reject.jpg` | `dev=reset,files:oversize,scroll:1900` | 附件题内联提示「文件大小 25.0 MB，超出单个上限 20 MB，已取消上传」，附件列表仍为空 |
| `08-apply-expired-readonly.jpg` | `dev=expired` | 截止 `2026-11-28 18:00`、倒计时「申请已截止」、横幅「申请已截止」、输入置灰 |
| `09-apply-expired-bottom.jpg` | `dev=expired,scroll:1240` | 底部「申请已截止，表单为只读状态」，无提交按钮 |
| `10-result-after-submit.jpg` | `dev=reset,fill:full,submit`（真实提交后跳转）| 「已提交，等待初审」、申请编号 `mock-sub-1`、5 阶段进度条停在「初审中 30%」|

## 控制台日志（`logs/`）

日志由 `node scripts/read-console.mjs --project <仓库> --pattern "<正则>"` 从模拟器 console 缓冲区读出，脚本只做 JSON 解码与按行输出，不改写内容。行首标记含义：

- `[page] state expired=… readonly=… fields=… deadline=…`：模板加载后的状态快照。
- `[draft] restore reason=… restored=… coerced=… dropped=…`：草稿恢复结果（`reason` 取值 `empty` / `malformed` / `schema_unsupported` / `template_mismatch` / `restored`）。
- `[draft] saved reason=… answered=… savedAt=…`：一次草稿落盘（`reason` 为 `timer` / `hide` / `unload` / `manual`）。
- `[AC1] validate failed errors=… first=…` 与 `[AC1] scroll-first-error {…}`：首错定位与滚动目标。
- `[AC3] file-rejected code=… size=… message=… attached=…`：附件被拒的判定结果与拒绝后的附件数。
- `[submit] ok submissionId=…` / `[result] submissionId=… status=…`：提交与结果页。

## 复跑顺序

按 01 → 10 的顺序执行即可得到同一组状态（`dev=reset` 保证草稿从零开始）：

```powershell
$env:USERPROFILE="C:/Users/Administrator"
$p = "<仓库绝对路径>"
$page = "pages/academy/bootcamp/apply/index"

wechatide -c dsh-3 simulator_open_page --project $p --page $page --query "dev=reset"
wechatide -c dsh-3 simulator_screenshot --project $p --path "docs/checks/screenshots/01-apply-default.jpg"
node scripts/read-console.mjs --project $p --pattern "draft|page|AC|submit"
```

各状态对应的 `--query` 见 README「联调入口」表。模拟器不能导出视频，故未提供录屏文件。

## 单测与类型检查

- `docs/checks/test-run.log`：`npx vitest run --reporter=verbose` 完整输出，末行 `EXIT=0`，13 个文件 120 个用例全绿。
- `docs/checks/typecheck.log`：`npx tsc --noEmit -p tsconfig.json` 输出与 `EXIT=0`。

## 说明

- 台账里的期望值与实测值必须逐字相同，这是 `check-evidence` 的硬性断言；改动证据时两者要一起改。
- `docs/checks/logs/*.log` 是原始控制台输出，含时间戳与行序，未做删改。
- 截图与日志来自同一台机器、同一次会话；重新采集会得到新的时间戳，属正常差异。
