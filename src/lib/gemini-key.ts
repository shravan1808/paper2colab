export const MIN_GEMINI_KEY_LENGTH = 10;

export function validateGeminiKeyFormat(key: string): {
  isValid: boolean;
  message: string;
} {
  const trimmed = key.trim();
  if (!trimmed) {
    return {
      isValid: false,
      message: "Enter your Google AI Studio Gemini API key (e.g. AQ... or AIza...)",
    };
  }
  if (/\s/.test(trimmed) || trimmed.length < MIN_GEMINI_KEY_LENGTH) {
    return {
      isValid: false,
      message:
        "Invalid format: Gemini API keys cannot contain spaces and must be at least 10 characters",
    };
  }
  return {
    isValid: true,
    message: "Valid format — used per-request and never stored on server",
  };
}
