// 读取模拟器 console 缓冲区并只输出命中行，供证据留档（README「证据复跑」有说明）。
import { execSync } from "node:child_process";

const args = process.argv.slice(2);
function argOf(name, fallback) {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
}

const project = argOf("--project", process.cwd());
const pattern = argOf("--pattern", ".");
const cli = process.env.WECHATIDE_CLI || "E:/微信web开发者工具/wechatide.cmd";
const client = process.env.WECHATIDE_CLIENT || "dsh-3";
// Windows 下 .cmd 必须经 cmd.exe 调起；整条命令行自己拼好，避免含空格的 --command 被拆成多个参数。
const cmdLine = [
  JSON.stringify(cli),
  "-c",
  client,
  "get_simulator_console",
  "--project",
  JSON.stringify(project),
  "--command",
  JSON.stringify("grep -E " + pattern),
].join(" ");

const raw = execSync(cmdLine, {
  encoding: "utf8",
  shell: "cmd.exe",
  env: { ...process.env, USERPROFILE: process.env.USERPROFILE || "C:/Users/Administrator" },
  maxBuffer: 8 * 1024 * 1024,
});
const start = raw.indexOf("{");
let parsed = null;
try {
  parsed = JSON.parse(raw.slice(start));
} catch {
  process.stderr.write("console 返回无法解析：" + raw.slice(0, 400) + "\n");
  process.exit(1);
}
if (!parsed || typeof parsed.result !== "string") {
  process.stderr.write("console 读取失败：" + raw.slice(0, 400) + "\n");
  process.exit(1);
}
// result 是再编码一次的字符串数组，逐行解码后只保留日志正文。
parsed.result.split("\n").forEach((row) => {
  const trimmed = row.trim();
  if (trimmed === "" || trimmed === "--") return;
  try {
    const entry = JSON.parse(trimmed);
    if (Array.isArray(entry) && entry.length >= 2) process.stdout.write(entry[1] + "\n");
    else process.stdout.write(trimmed + "\n");
  } catch {
    process.stdout.write(trimmed + "\n");
  }
});

void args;
