import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { config } from "../../config/env.js";

// The one place the platform talks to an AI model. Everything else asks for "structured output matching this
// schema" and gets a validated object back, so the provider can be swapped (or faked in tests) without touching
// the features that use it.

export type StructuredRequest<T> = {
  // Stable instructions (cacheable).
  system: string;
  // The material to work on.
  prompt: string;
  schema: z.ZodType<T>;
  maxTokens?: number;
};
export type StructuredResult<T> = { data: T; model: string };

export interface AiProvider {
  readonly name: string;
  generate<T>(request: StructuredRequest<T>): Promise<StructuredResult<T>>;
}

export class AiUnavailableError extends Error {
  constructor(message = "AI is not configured (ANTHROPIC_API_KEY)") {
    super(message);
    this.name = "AiUnavailableError";
  }
}

class AnthropicProvider implements AiProvider {
  readonly name = "anthropic";
  private client: Anthropic;

  constructor(
    apiKey: string,
    private readonly model: string,
  ) {
    this.client = new Anthropic({ apiKey, timeout: 120_000 });
  }

  async generate<T>({ system, prompt, schema, maxTokens = 16_000 }: StructuredRequest<T>) {
    const response = await this.client.beta.messages.parse({
      model: this.model,
      max_tokens: maxTokens,
      // If a safety classifier declines, the API retries on a suitable fallback model in the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(schema) },
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: prompt }],
    });
    if (response.stop_reason === "refusal") throw new Error("The AI declined to process this request");
    if (response.stop_reason === "max_tokens") throw new Error("The AI response was cut off");
    if (response.parsed_output == null) throw new Error("The AI response did not match the expected format");
    return { data: response.parsed_output as T, model: response.model };
  }
}

let override: AiProvider | null | undefined;

// Replaces the provider in tests (null = behave as if AI is not configured). Pass undefined to restore.
export const setAiProviderForTests = (provider: AiProvider | null | undefined) => {
  override = provider;
};

let instance: AiProvider | null = null;
export function getAiProvider(): AiProvider | null {
  if (override !== undefined) return override;
  if (!config.ai.enabled || !config.ai.apiKey) return null;
  instance ??= new AnthropicProvider(config.ai.apiKey, config.ai.model);
  return instance;
}

export const isAiAvailable = () => getAiProvider() !== null;
