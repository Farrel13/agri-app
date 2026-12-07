import { GoogleGenerativeAI } from "@google/generative-ai";

export const DEFAULT_GEMINI_TIMEOUT_MS = 10_000;

export function getGeminiApiKey(): string {
  return process.env.GOOGLE_AI_API_KEY?.trim() || "";
}

export function isGeminiApiKeyConfigured(apiKey: string): boolean {
  return Boolean(apiKey && apiKey.length >= 10 && !apiKey.includes("Anti-Prompt"));
}

export function createGeminiClient(apiKey = getGeminiApiKey()): GoogleGenerativeAI {
  return new GoogleGenerativeAI(apiKey);
}

/**
 * Returns a deduplicated list of Gemini model candidates, starting with GEMINI_MODEL if configured.
 */
export function getGeminiModelCandidates(): string[] {
  return Array.from(
    new Set(
      [
        process.env.GEMINI_MODEL?.trim(),
        "gemini-2.5-flash",
        "gemini-1.5-flash",
      ].filter(Boolean) as string[]
    )
  );
}
