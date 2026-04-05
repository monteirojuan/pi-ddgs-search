/**
 * DDGS Web Search Extension for Pi
 *
 * Provides two tools:
 * - web_search: Search the web using multiple backends (metasearch)
 * - extract_content: Extract full content from URLs
 *
 * Requirements:
 * - ddgs CLI: pip install ddgs
 */

import { Type } from "@sinclair/typebox";
import { StringEnum } from "@mariozechner/pi-ai";
import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readFile, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";

interface SearchResult {
  title: string;
  href: string;
  body: string;
}

interface ExtractResult {
  url: string;
  content: string;
}

export default function (pi: ExtensionAPI) {
  // Tool 1: web_search
  pi.registerTool({
    name: "web_search",
    label: "Web Search",
    description:
      "Search the web using multiple backends. Returns titles, URLs, and snippets for each result.",
    promptSnippet: "Search the web for information using multiple backends",
    promptGuidelines: [
      "Use web_search when you need current information from the internet",
      "Use web_search to find documentation, articles, or references",
      "Prefer specific search queries over broad ones for better results",
      "Use extract_content after web_search to get full page content from selected URLs",
    ],
    parameters: Type.Object({
      query: Type.String({ description: "Search query" }),
      max_results: Type.Optional(
        Type.Number({
          description: "Maximum number of results to return (default: 10)",
          minimum: 1,
          maximum: 50,
        })
      ),
      region: Type.Optional(
        Type.String({
          description:
            "Region code for localized results (e.g., us-en, uk-en, br-pt, de-de)",
        })
      ),
      timelimit: Type.Optional(
        StringEnum(["d", "w", "m", "y"] as const, {
          description: "Time limit: d=day, w=week, m=month, y=year",
        })
      ),
      backend: Type.Optional(
        StringEnum(
          [
            "auto",
            "all",
            "bing",
            "brave",
            "duckduckgo",
            "google",
            "grokipedia",
            "mojeek",
            "yandex",
            "yahoo",
            "wikipedia",
          ] as const,
          {
            description: "Search backend to use (default: auto)",
          }
        )
      ),
    }),

    async execute(_toolCallId, params, signal, onUpdate) {
      const { query, max_results = 10, region, timelimit, backend } = params;

      const args = ["text", "-q", query, "-m", String(max_results)];

      if (region) args.push("-r", region);
      if (timelimit) args.push("-t", timelimit);
      if (backend) args.push("-b", backend);

      const tempFile = join(tmpdir(), `ddgs-${randomUUID()}.json`);
      args.push("-o", tempFile);

      onUpdate?.({
        content: [{ type: "text", text: `Searching for: ${query}...` }],
      });

      try {
        const result = await pi.exec("ddgs", args, { signal, timeout: 30000 });

        if (signal?.aborted) {
          return {
            content: [{ type: "text", text: "Search cancelled" }],
            details: { cancelled: true },
          };
        }

        if (result.code !== 0) {
          return {
            content: [
              {
                type: "text",
                text: `Search failed: ${result.stderr || "Unknown error"}`,
              },
            ],
            details: { error: result.stderr, exitCode: result.code },
            isError: true,
          };
        }

        let results: SearchResult[];
        try {
          const jsonContent = await readFile(tempFile, "utf8");
          results = JSON.parse(jsonContent) as SearchResult[];
        } catch (parseError) {
          return {
            content: [
              {
                type: "text",
                text: `Failed to parse search results: ${parseError}`,
              },
            ],
            details: { error: String(parseError) },
            isError: true,
          };
        } finally {
          try {
            await unlink(tempFile);
          } catch {
            // Ignore cleanup errors
          }
        }

        if (!results || results.length === 0) {
          return {
            content: [
              { type: "text", text: `No results found for: ${query}` },
            ],
            details: { query, resultCount: 0 },
          };
        }

        const formattedResults = results
          .map(
            (r, i) =>
              `${i + 1}. **${r.title}**\n   URL: ${r.href}\n   ${r.body}`
          )
          .join("\n\n");

        return {
          content: [
            {
              type: "text",
              text: `Found ${results.length} results for "${query}":\n\n${formattedResults}`,
            },
          ],
          details: {
            query,
            resultCount: results.length,
            results,
          },
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Search error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          details: { error: String(error) },
          isError: true,
        };
      }
    },
  });

  // Tool 2: extract_content
  pi.registerTool({
    name: "extract_content",
    label: "Extract Content",
    description:
      "Extract and parse content from a URL. Returns formatted content (Markdown, plain text, etc).",
    promptSnippet: "Extract content from a URL",
    promptGuidelines: [
      "Use extract_content after web_search to get full page content from selected URLs",
      "Extract content when you need detailed information beyond search snippets",
      "Use text_markdown format for best LLM comprehension",
    ],
    parameters: Type.Object({
      url: Type.String({
        description: "URL to extract content from",
      }),
      format: Type.Optional(
        StringEnum(
          ["text_markdown", "text_plain", "text_rich", "text", "content"] as const,
          {
            description:
              "Output format (default: text_markdown which converts HTML to Markdown)",
          }
        )
      ),
    }),

    async execute(_toolCallId, params, signal, onUpdate) {
      const { url, format = "text_markdown" } = params;

      const args = ["extract", "-u", url, "-f", format];

      const tempFile = join(tmpdir(), `ddgs-extract-${randomUUID()}.json`);
      args.push("-o", tempFile);

      onUpdate?.({
        content: [{ type: "text", text: `Extracting content from: ${url}...` }],
      });

      try {
        const result = await pi.exec("ddgs", args, { signal, timeout: 30000 });

        if (signal?.aborted) {
          return {
            content: [{ type: "text", text: "Extraction cancelled" }],
            details: { cancelled: true },
          };
        }

        if (result.code !== 0) {
          return {
            content: [
              {
                type: "text",
                text: `Failed to extract content: ${result.stderr || "Unknown error"}`,
              },
            ],
            details: { error: result.stderr, exitCode: result.code, url },
            isError: true,
          };
        }

        let extractData: ExtractResult;
        try {
          const jsonContent = await readFile(tempFile, "utf8");
          const parsed = JSON.parse(jsonContent) as
            | ExtractResult
            | ExtractResult[];
          extractData = Array.isArray(parsed) ? parsed[0] : parsed;
        } catch (parseError) {
          return {
            content: [
              {
                type: "text",
                text: `Failed to parse extracted content: ${parseError}`,
              },
            ],
            details: { error: String(parseError), url },
            isError: true,
          };
        } finally {
          try {
            await unlink(tempFile);
          } catch {
            // Ignore cleanup errors
          }
        }

        if (!extractData || !extractData.content) {
          return {
            content: [
              { type: "text", text: `No content extracted from: ${url}` },
            ],
            details: { url, contentLength: 0 },
          };
        }

        return {
          content: [
            {
              type: "text",
              text: extractData.content,
            },
          ],
          details: {
            url,
            format,
            contentLength: extractData.content.length,
          },
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Extraction error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          details: { error: String(error), url },
          isError: true,
        };
      }
    },
  });
}
