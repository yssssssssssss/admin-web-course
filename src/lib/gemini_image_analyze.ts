import { isJsonObject, parseJsonResponse, parseStrictJsonFromTexts } from "@/lib/strict_json";

type GeminiProvider = {
  name: string;
  baseUrl: string;
  key: string;
};

const clean = (value: unknown) => {
  if (typeof value === "string") return value.trim();
  if (value == null) return "";
  return String(value).trim();
};

const readEnvFirst = (...names: string[]) => {
  for (const name of names) {
    const value = clean(process.env[name]);
    if (value) return value;
  }
  return "";
};

const normalizeBaseUrlToV1beta = (baseUrl: string) => {
  const normalized = clean(baseUrl).replace(/\/+$/, "");
  if (!normalized) return "";
  return /\/v1(?:beta)?$/i.test(normalized) ? normalized : `${normalized}/v1beta`;
};

const stripDataUrlPrefix = (dataUrlOrBase64: string) => {
  const trimmed = clean(dataUrlOrBase64);
  const commaIndex = trimmed.indexOf(",");
  return commaIndex >= 0 ? trimmed.slice(commaIndex + 1) : trimmed;
};

// Extract candidate part texts from Gemini response payload.
const extractTexts = (payload: unknown) => {
  const out: string[] = [];
  if (!isJsonObject(payload) || !Array.isArray(payload.candidates)) return out;
  const candidates: unknown[] = payload.candidates;
  for (const candidate of candidates) {
    if (!isJsonObject(candidate) || !isJsonObject(candidate.content)) continue;
    const parts = candidate.content.parts;
    if (!Array.isArray(parts)) continue;
    for (const part of parts) {
      if (!isJsonObject(part)) continue;
      const text = clean(part.text);
      if (text) out.push(text);
    }
  }
  return out;
};

const callGeminiGenerateContent = async ({
  baseUrl,
  key,
  model,
  parts,
  generationConfig,
  timeoutMs = 120_000,
}: {
  baseUrl: string;
  key: string;
  model: string;
  parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>;
  generationConfig?: Record<string, unknown>;
  timeoutMs?: number;
}) => {
  const url = `${normalizeBaseUrlToV1beta(baseUrl)}/models/${clean(model)}:generateContent`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(1, Number(timeoutMs) || 120_000));
  try {
    const resp = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${clean(key)}`,
      },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig,
      }),
      signal: controller.signal,
    });

    const data = await parseJsonResponse(resp);
    if (!resp.ok) {
      throw Object.assign(new Error(`Gemini request failed: ${resp.status}`), {
        status: resp.status, response: data,
      });
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
};

// Provider order: Yunwu -> IkunCode. Keys/bases are configured via env vars.
const buildProviders = (): GeminiProvider[] => {
  const yunwuKey = readEnvFirst("REPORT_OCCASION_YUNWU_KEY", "GEMINI_YUNWU_KEY", "BROWSE_AI_YUNWU_KEY");
  const yunwuBase = readEnvFirst("REPORT_OCCASION_YUNWU_BASE", "GEMINI_YUNWU_BASE", "BROWSE_AI_YUNWU_BASE");

  const ikunKey = readEnvFirst(
    "REPORT_OCCASION_IKUNCODE_TEXT_KEY",
    "GEMINI_IKUNCODE_TEXT_KEY",
    "BROWSE_AI_IKUNCODE_TEXT_KEY",
    "REPORT_OCCASION_IKUNCODE_KEY",
    "GEMINI_IKUNCODE_KEY",
    "BROWSE_AI_IKUNCODE_KEY",
  );
  const ikunBase = readEnvFirst("REPORT_OCCASION_IKUNCODE_BASE", "GEMINI_IKUNCODE_BASE", "BROWSE_AI_IKUNCODE_BASE");

  const providers: GeminiProvider[] = [];
  if (yunwuKey && yunwuBase) providers.push({ name: "Yunwu", baseUrl: yunwuBase, key: yunwuKey });
  if (ikunKey && ikunBase) providers.push({ name: "IkunCode", baseUrl: ikunBase, key: ikunKey });
  if (!providers.length) {
    throw new Error("No Gemini providers configured. Set REPORT_OCCASION_*, GEMINI_*, or BROWSE_AI_* env vars.");
  }
  return providers;
};

export async function analyzeImageToStrictJson({
  imageDataUrlOrBase64,
  prompt,
  model = "gemini-3-flash-preview",
  timeoutMs = 120_000,
}: {
  imageDataUrlOrBase64: string;
  prompt: string;
  model?: string;
  timeoutMs?: number;
}): Promise<{ provider: string; parsed: unknown; raw: unknown }> {
  const providers = buildProviders();
  const imageBase64 = stripDataUrlPrefix(imageDataUrlOrBase64);

  const parts = [
    { inlineData: { mimeType: "image/jpeg", data: imageBase64 } },
    { text: clean(prompt) },
  ];

  let lastErr: unknown = null;
  for (const provider of providers) {
    try {
      const payload = await callGeminiGenerateContent({
        baseUrl: provider.baseUrl,
        key: provider.key,
        model,
        parts,
        generationConfig: { responseMimeType: "application/json" },
        timeoutMs,
      });

      const texts = extractTexts(payload);
      const parsed = parseStrictJsonFromTexts(texts);
      return { provider: provider.name, parsed, raw: payload };
    } catch (e) {
      lastErr = e;
    }
  }

  throw lastErr || new Error("All Gemini providers failed");
}
