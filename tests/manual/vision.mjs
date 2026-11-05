// Manual test: vision-mcp describeImage() against the real NVIDIA endpoint.
// Run: node tests/manual/vision.mjs   (needs network + the nvidia key)
// The key is NEVER hardcoded: it comes from NVIDIA_API_KEY or mod/secrets/nvidia-api-key.txt.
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
process.env.NVIDIA_API_KEY = apiKey();

const { describeImage } = await import("file:///C:/Users/Hp/.config/opencode/vision-mcp/index.js");

let pass = 0, fail = 0;
const check = (n, ok, extra = "") => {
  if (ok) { pass++; console.log(`ok   ${n}`); }
  else { fail++; console.log(`FAIL ${n} ${extra}`); }
};

// Build a throwaway PNG with known text so the assertion is exact.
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
const { execSync } = await import("child_process");
execSync(`powershell -NoProfile -Command "${script.replace(/\r?\n/g, "; ").replace(/"/g, "'")}"`);
const img = tmp + "\\visiontest.png";

const t0 = Date.now();
const out = await describeImage(img, "What exact words are written in this image? Answer with just the words.");
const ms = Date.now() - t0;
check("reads text from PNG", /VISION OK 42/i.test(out), JSON.stringify(out.slice(0, 120)));
check(`fast enough (${ms} ms)`, ms < 15000);

// Missing key must fail loudly, not silently.
const saved = process.env.NVIDIA_API_KEY;
delete process.env.NVIDIA_API_KEY;
delete process.env.NIM_API_KEY;
let threw = "";
try { await describeImage(img, "x"); } catch (e) { threw = e.message; }
check("no key -> clear error", /NVIDIA_API_KEY/.test(threw), threw);
process.env.NVIDIA_API_KEY = saved;

// Unsupported extension must be rejected before any network call.
let threw2 = "";
try { await describeImage(resolve(import.meta.dirname, "../../package.json"), "x"); } catch (e) { threw2 = e.message; }
check("non-image rejected", /Unsupported image format/.test(threw2), threw2);

// Missing file must surface a real error.
let threw3 = "";
try { await describeImage("C:/Users/Hp/definitely-missing.png", "x"); } catch (e) { threw3 = e.code || e.message; }
check("missing file errors", /ENOENT|no such file/i.test(String(threw3)), threw3);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
