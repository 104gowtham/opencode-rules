#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { readFileSync } from "fs";
import { execSync } from "child_process";
import { resolve, extname } from "path";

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

function getGitHubToken() {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (token) return token;
  try {
    return execSync("gh auth token", { encoding: "utf-8" }).trim();
  } catch {
    throw new Error("No GitHub token found. Run 'gh auth login' or set GITHUB_TOKEN.");
  }
}

async function getCopilotToken(githubToken) {
  const res = await fetch("https://api.github.com/copilot_internal/v2/token", {
    method: "GET",
    headers: {
      Authorization: `Bearer ${githubToken}`,
      "User-Agent": "VisionMCP/1.0",
      Accept: "application/json",
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to get Copilot token (${res.status}): ${text}`);
  }
  const data = await res.json();
  return data.token;
}

async function describeImage(filePath, prompt = "Describe this image in detail. If it is a logo or icon, describe the shapes, colors, text, and visual elements precisely.") {
  const absolutePath = resolve(filePath);
  const ext = extname(absolutePath).toLowerCase();
  const mimeType = MIME_MAP[ext];
  if (!mimeType) {
    throw new Error(`Unsupported image format: ${ext}. Supported: ${Object.keys(MIME_MAP).join(", ")}`);
  }

  const imageBuffer = readFileSync(absolutePath);
  const base64Data = imageBuffer.toString("base64");
  const dataUrl = `data:${mimeType};base64,${base64Data}`;

  const githubToken = getGitHubToken();
  const copilotToken = await getCopilotToken(githubToken);

  const model = "openai/gpt-4o";
  const body = {
    model,
    messages: [
      {
        role: "system",
        content: "You are a visual analysis assistant. Describe images precisely, focusing on shapes, colors, text, layout, and visual elements. Be specific and detailed.",
      },
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          { type: "image_url", image_url: { url: dataUrl, detail: "high" } },
        ],
      },
    ],
    max_tokens: 1024,
  };

  const res = await fetch("https://api.individual.githubcopilot.com/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${copilotToken}`,
      "Content-Type": "application/json",
      "Editor-Version": "opencode/1.0",
      "Editor-Plugin-Version": "VisionMCP/1.0",
      "Copilot-Vision-Request": "true",
      "User-Agent": "VisionMCP/1.0",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Copilot API error (${res.status}): ${text}`);
  }

  const result = await res.json();
  return result.choices?.[0]?.message?.content || "(no description returned)";
}

const server = new McpServer({
  name: "vision",
  version: "1.0.0",
});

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
      return {
        content: [{ type: "text", text: description }],
      };
    } catch (err) {
      return {
        content: [{ type: "text", text: `Error: ${err.message}` }],
        isError: true,
      };
    }
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("vision-mcp server running on stdio");
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
