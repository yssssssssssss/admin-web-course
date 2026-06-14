import { parseStrictJsonFromTexts } from "@/lib/strict_json";

const clean = (value: unknown) => {
  if (typeof value === "string") return value.trim();
  if (value == null) return "";
  return String(value).trim();
};

const normalizeBaseUrl = (baseUrl: string) => {
  const normalized = clean(baseUrl).replace(/\/+$/, "");
  if (!normalized) return "";
  return /\/v1$/i.test(normalized) ? normalized : `${normalized}/v1`;
};

const parseJsonResponse = async (resp: Response) => {
  const text = await resp.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

type ChatContentPart = {
  text?: unknown;
  content?: unknown;
};

type ChatCompletionChoice = {
  message?: {
    content?: string | ChatContentPart[];
  };
};

type ChatCompletionPayload = {
  choices?: ChatCompletionChoice[];
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const extractTextsFromChatCompletions = (payload: ChatCompletionPayload) => {
  const out: string[] = [];
  const choices = Array.isArray(payload?.choices) ? payload.choices : [];
  for (const choice of choices) {
    const content = choice?.message?.content;
    if (typeof content === "string") {
      const text = clean(content);
      if (text) out.push(text);
      continue;
    }
    if (!Array.isArray(content)) continue;
    for (const part of content) {
      const text = clean(part?.text ?? part?.content ?? part);
      if (text) out.push(text);
    }
  }
  return out;
};

const callChatCompletions = async ({
  baseUrl,
  apiKey,
  model,
  prompt,
  imageDataUrl,
  timeoutMs = 120_000,
}: {
  baseUrl: string;
  apiKey: string;
  model: string;
  prompt: string;
  imageDataUrl: string;
  timeoutMs?: number;
}) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(1, Number(timeoutMs) || 120_000));
  try {
    const resp = await fetch(`${normalizeBaseUrl(baseUrl)}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${clean(apiKey)}`,
      },
      body: JSON.stringify({
        model: clean(model),
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: clean(prompt) },
              { type: "image_url", image_url: { url: clean(imageDataUrl), detail: "auto" } },
            ],
          },
        ],
        stream: false,
      }),
      signal: controller.signal,
    });

    const data = await parseJsonResponse(resp);
    if (!resp.ok) {
      const err = new Error(`OpenAI-compatible image analyze request failed: ${resp.status}`);
      Object.assign(err, { status: resp.status, response: data });
      throw err;
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
};

export async function analyzeImageToStrictJsonViaOpenAICompatible({
  imageDataUrlOrBase64,
  prompt,
  model,
  timeoutMs = 120_000,
}: {
  imageDataUrlOrBase64: string;
  prompt: string;
  model?: string;
  timeoutMs?: number;
}): Promise<{ provider: string; parsed: unknown; raw: unknown; modelUsed: string }> {
  const apiKey = clean(process.env.OTOKAPI_API_KEY);
  const baseUrl = clean(process.env.OTOKAPI_BASE_URL) || "https://otokapi.com";
  const modelUsed = clean(process.env.OTOKAPI_MODEL) || clean(model) || "gpt-5.5";
  if (!apiKey) {
    throw new Error("OtokAPI not configured. Set OTOKAPI_API_KEY env var.");
  }

  const payload = await callChatCompletions({
    baseUrl,
    apiKey,
    model: modelUsed,
    prompt,
    imageDataUrl: imageDataUrlOrBase64,
    timeoutMs,
  });

  const parsed = parseStrictJsonFromTexts(extractTextsFromChatCompletions(isObject(payload) ? payload : {}));
  return { provider: "OtokAPI", parsed, raw: payload, modelUsed };
}
