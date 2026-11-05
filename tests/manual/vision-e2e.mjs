// Manual test: full MCP handshake against vision-mcp over stdio.
// Run: node tests/manual/vision-e2e.mjs   (needs network + the nvidia key)
// The key is NEVER hardcoded: it comes from NVIDIA_API_KEY or mod/secrets/nvidia-api-key.txt.
import { spawn, execSync } from "child_process";
import { readFileSync } from "fs";
import { resolve } from "path";

function apiKey() {
  if (process.env.NVIDIA_API_KEY) return process.env.NVIDIA_API_KEY;
  const p = resolve(import.meta.dirname, "../../mod/secrets/nvidia-api-key.txt");
  try {
    return readFileSync(p, "utf8").trim();
  } catch {
    throw new Error(`No NVIDIA_API_KEY and could not read ${p}`);
  }
}

const tmp = process.env.TEMP + "\\opencode";
const script = `
Add-Type -AssemblyName System.Drawing
$bmp = New-Object System.Drawing.Bitmap(240,90)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::White)
$f = New-Object System.Drawing.Font('Arial',26,[System.Drawing.FontStyle]::Bold)
$g.DrawString('VISION OK 42',$f,[System.Drawing.Brushes]::DarkBlue,8,25)
$g.Dispose()
$bmp.Save('${tmp}\\visiontest.png',[System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
`;
execSync(`powershell -NoProfile -Command "${script.replace(/\r?\n/g, "; ").replace(/"/g, "'")}"`);

const env = {
  ...process.env,
  NVIDIA_API_KEY: apiKey(),
  VISION_MODEL: process.env.VISION_MODEL || "nvidia/nemotron-3.5-super-vl-120b-a12b",
};

const child = spawn("node", ["C:/Users/Hp/.config/opencode/vision-mcp/index.js"], { env, stdio: ["pipe", "pipe", "pipe"] });

let buf = "";
const pending = new Map();
let id = 0;
const call = (method, params) => new Promise((res, rej) => {
  const msgId = ++id;
  pending.set(msgId, { res, rej });
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: msgId, method, params }) + "\n");
  setTimeout(() => pending.has(msgId) && (pending.delete(msgId), rej(new Error(`${method} timed out`))), 60000);
});

child.stdout.on("data", (d) => {
  buf += d.toString();
  let i;
  while ((i = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, i).trim();
    buf = buf.slice(i + 1);
    if (!line) continue;
    let msg;
    try { msg = JSON.parse(line); } catch { continue; }
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? p.rej(new Error(JSON.stringify(msg.error))) : p.res(msg.result);
    }
  }
});
child.stderr.on("data", (d) => console.error("[server]", d.toString().trim()));

let pass = 0, fail = 0;
const check = (n, ok, extra = "") => ok ? (pass++, console.log(`ok   ${n}`)) : (fail++, console.log(`FAIL ${n} ${extra}`));

try {
  const init = await call("initialize", {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "vision-selftest", version: "1.0.0" },
  });
  check("initialize", init?.serverInfo?.name === "vision", JSON.stringify(init?.serverInfo));

  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");

  const list = await call("tools/list", {});
  const names = (list?.tools || []).map((t) => t.name);
  check("tools/list has describe_image", names.includes("describe_image"), JSON.stringify(names));

  const res = await call("tools/call", {
    name: "describe_image",
    arguments: { file_path: tmp + "\\visiontest.png", prompt: "Read the exact words in this image." },
  });
  const text = res?.content?.[0]?.text || "";
  check("tools/call reads text", /VISION OK 42/i.test(text), JSON.stringify(text.slice(0, 150)));
} catch (e) {
  fail++;
  console.log("FAIL handshake:", e.message);
} finally {
  child.kill();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
