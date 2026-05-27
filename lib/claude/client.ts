import Anthropic from "@anthropic-ai/sdk";
import { env } from "@/lib/env";

let _client: Anthropic | null = null;

export function anthropic(): Anthropic {
  if (!_client) {
    _client = new Anthropic({
      apiKey: env.ANTHROPIC_API_KEY,
      maxRetries: 1,
    });
  }
  return _client;
}

export const MODELS = {
  generate: "claude-sonnet-4-6",
  edit:     "claude-sonnet-4-6",
  quick:    "claude-haiku-4-5",
} as const;

// Hard cap on output tokens. Prevents prompt-injection token-burn attacks.
export const MAX_OUTPUT_TOKENS = 4096;

// Hard cap on user prompt length before we send to Claude. 8k chars ~ 2k tokens.
export const MAX_USER_PROMPT_CHARS = 8000;
