#!/usr/bin/env node

// vision-mcp — image description over NVIDIA NIM.
//
// History: this server used to mint a GitHub Copilot token
// (api.github.com/copilot_internal/v2/token) and call
// api.individual.githubcopilot.com. That endpoint now answers 403 for
// non-editor callers, so the whole path was dead. Repointed 2026-11-05 to
// NVIDIA NIM's OpenAI-compatible API, which accepts `image_url` data URLs.
//
// Verified 2026-11-05: nvidia/nemotron-3.5-super-vl-120b-a12b reads text from
// a PNG in ~1 s. NOTE: it emits `reasoning_content` first, so max_tokens must
// stay well above a handful or `content` comes back empty.

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { readFileSync } from "fs";
import { resolve, extname } from "path";
import { fileURLToPath } from "url";

const MIME_MAP = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".bmp": "image/bmp",
  ".tiff": "image/tiff",
  ".tif": "image/tiff",
  ".heic": "image/heic",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
};

const DEFAULT_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b";
const ENDPOINT = "https://integrate.api.nvidia.com/v1/chat/completions";
const MAX_BYTES = 20 * 1024 * 1024; // NIM rejects very large payloads anyway
const SYSTEM_PROMPT =
  "You are a visual analysis assistant. Describe images precisely — shapes, colors, text (transcribe it exactly), layout, UI elements, and anything anomalous. Be specific and concise.";

function apiKey() {
  const key = process.env.NVIDIA_API_KEY || process.env.NIM_API_KEY;
  if (!key) {
    throw new Error(
      "No NVIDIA API key. Set NVIDIA_API_KEY in the vision MCP environment block in opencode.jsonc."
    );
  }
  return key;
}

export async function describeImage(
  filePath,
  prompt = "Describe this image in detail.",
  model = process.env.VISION_MODEL || DEFAULT_MODEL
) {
  const absolutePath = resolve(filePath);
  const ext = extname(absolutePath).toLowerCase();
  const mimeType = MIME_MAP[ext];
  if (!mimeType) {
    throw new Error(
      `Unsupported image format: ${ext || "(none)"}. Supported: ${Object.keys(MIME_MAP).join(", ")}`
    );
  }

  const imageBuffer = readFileSync(absolutePath);
  if (imageBuffer.length > MAX_BYTES) {
    throw new Error(
      `Image is ${(imageBuffer.length / 1048576).toFixed(1)} MB; the limit here is ${MAX_BYTES / 1048576} MB. Downscale it first.`
    );
  }
  const dataUrl = `data:${mimeType};base64,${imageBuffer.toString("base64")}`;

  const body = {
    model,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          { type: "image_url", image_url: { url: dataUrl } },
        ],
      },
    ],
    max_tokens: 1024,
    temperature: 0.2,
  };

  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey()}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`NVIDIA NIM error (${res.status}): ${text.slice(0, 500)}`);
  }

  const result = await res.json();
  const msg = result.choices?.[0]?.message;
  const answer = (msg?.content || "").trim();
  if (answer) return answer;
  // Reasoning-only reply: surface it rather than pretending the image said nothing.
  const reasoning = (msg?.reasoning_content || "").trim();
  return reasoning
    ? `(model returned reasoning only — raise max_tokens)\n${reasoning}`
    : "(no description returned)";
}

export function buildServer() {
  const server = new McpServer({ name: "vision", version: "2.0.0" });

  server.tool(
    "describe_image",
    "Analyze and describe an image file. Returns a detailed text description of the image contents, including shapes, colors, text, and visual elements.",
    {
      file_path: z.string().describe("Absolute path to the image file (PNG, JPG, GIF, WebP, BMP, TIFF, HEIC, AVIF)"),
      prompt: z.string().optional().describe("Optional custom prompt for what to look for in the image"),
    },
    async ({ file_path, prompt }) => {
      try {
        const description = await describeImage(file_path, prompt);
        return { content: [{ type: "text", text: description }] };
      } catch (err) {
        return { content: [{ type: "text", text: `Error: ${err.message}` }], isError: true };
      }
    }
  );

  return server;
}

async function main() {
  const server = buildServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(
    `vision-mcp v2 running on stdio (model ${process.env.VISION_MODEL || DEFAULT_MODEL})`
  );
}

const invokedDirectly =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  main().catch((err) => {
    console.error("Fatal error:", err);
    process.exit(1);
  });
}
