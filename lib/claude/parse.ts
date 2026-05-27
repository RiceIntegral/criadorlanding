// Extract the JSON payload from Claude's <output>...</output> wrapper.
// Tolerant of leading/trailing whitespace and stray content outside the tags.

export interface GeneratedSite {
  html: string;
  css: string;
  js: string;
  summary: string;
}

export class ParseError extends Error {
  constructor(message: string, public readonly raw: string) {
    super(message);
    this.name = "ParseError";
  }
}

export function parseGeneratedOutput(raw: string): GeneratedSite {
  const match = raw.match(/<output>\s*([\s\S]*?)\s*<\/output>/);
  const body = (match ? match[1] : raw).trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    // Try to salvage by stripping leading/trailing prose Claude may have added.
    const start = body.indexOf("{");
    const end = body.lastIndexOf("}");
    if (start === -1 || end === -1 || end <= start) {
      throw new ParseError("No valid JSON found in Claude output", raw);
    }
    try {
      parsed = JSON.parse(body.slice(start, end + 1));
    } catch (e) {
      throw new ParseError(`JSON parse failed: ${(e as Error).message}`, raw);
    }
  }

  if (!parsed || typeof parsed !== "object") {
    throw new ParseError("Output is not an object", raw);
  }
  const obj = parsed as Record<string, unknown>;
  const html = typeof obj.html === "string" ? obj.html : "";
  if (!html.includes("<")) {
    throw new ParseError("Output missing or invalid 'html' field", raw);
  }

  return {
    html,
    css: typeof obj.css === "string" ? obj.css : "",
    js: typeof obj.js === "string" ? obj.js : "",
    summary: typeof obj.summary === "string" ? obj.summary : "",
  };
}
