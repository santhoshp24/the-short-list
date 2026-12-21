import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { StreamFn } from "@/lib/check/run";

let client: Anthropic | null = null;

/** Streams a beta Messages request. The API key stays on the server and is never logged. */
export const anthropicStream: StreamFn = (params, signal) => {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set");
  client ??= new Anthropic({ apiKey });
  return client.beta.messages.stream(params, { signal });
};

export const checkModel = () => process.env.CHECK_MODEL || "claude-sonnet-5-5";
