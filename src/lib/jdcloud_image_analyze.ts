import { parseStrictJsonFromTexts } from "@/lib/strict_json";

const clean = (value: unknown) => {
  if (typeof value === "string") return value.trim();
  if (value == null) return "";
  return String(value).trim();
};

const normalizeBaseUrl = (baseUrl: string) => clean(baseUrl).replace(/\/+$/, "");

const parseJsonResponse = async (resp: Response) => {
  const text = await resp.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

const extractTextsFromChatCompletions = (payload: any) => {
  const out: string[] = [];
  const choices = Array.isArray(payload?.choices) ? payload.choices : [];
  for (const choice of choices) {
    const message = choice?.message;
    const content = message?.content;
    if (typeof content === "string") {
      const t = clean(content);
      if (t) out.push(t);
      continue;
    }
    if (Array.isArray(content)) {
      for (const part of content) {
        const t = clean(part?.text ?? part?.content ?? part);
        if (t) out.push(t);
      }
      continue;
    }

    // Some providers may return extra fields like reasoning_content. We intentionally ignore them
    // to keep "strict JSON only" parsing stable. If content is missing but reasoning_content is
    // a JSON object string, allow it as a last resort.
    const reasoning = clean(message?.reasoning_content);
    if (reasoning.startsWith("{") && reasoning.endsWith("}")) {
      out.push(reasoning);
    }
  }
  return out;
};

const callJdcloudChatCompletions = async ({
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
  const url = `${normalizeBaseUrl(baseUrl)}/v1/chat/completions`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(1, Number(timeoutMs) || 120_000));
  try {
    const resp = await fetch(url, {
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
      const err: any = new Error(`JDCloud request failed: ${resp.status}`);
      err.status = resp.status;
      err.response = data;
      throw err;
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
};

export async function analyzeImageToStrictJsonViaJdcloud({
  imageDataUrlOrBase64,
  prompt,
  model,
  timeoutMs = 120_000,
}: {
  imageDataUrlOrBase64: string;
  prompt: string;
  model: string;
  timeoutMs?: number;
}): Promise<{ provider: string; parsed: any; raw: any; modelUsed: string }> {
  const apiKey = clean(process.env.JD_CLOUD_API_KEY);
  const baseUrl = clean(process.env.JD_CLOUD_BASE_URL) || "http://ai-api.jdcloud.com";
  if (!apiKey) {
    throw new Error("JDCloud not configured. Set JD_CLOUD_API_KEY env var.");
  }

  const payload = await callJdcloudChatCompletions({
    baseUrl,
    apiKey,
    model,
    prompt,
    imageDataUrl: imageDataUrlOrBase64,
    timeoutMs,
  });

  const texts = extractTextsFromChatCompletions(payload);
  const parsed = parseStrictJsonFromTexts(texts);
  return { provider: "JDCloud", parsed, raw: payload, modelUsed: model };
}
