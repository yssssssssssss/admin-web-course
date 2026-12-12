import { analyzeImageToStrictJson as analyzeViaGemini } from "@/lib/gemini_image_analyze";
import { analyzeImageToStrictJsonViaJdcloud } from "@/lib/jdcloud_image_analyze";
import { analyzeImageToStrictJsonViaOpenAICompatible } from "@/lib/openai_compatible_image_analyze";

const clean = (value: unknown) => {
  if (typeof value === "string") return value.trim();
  if (value == null) return "";
  return String(value).trim();
};

const normalizeProvider = (value: unknown) => clean(value).toLowerCase().replace(/[_\s]+/g, "-");

export async function analyzeImageToStrictJson({
  imageDataUrlOrBase64,
  prompt,
  model,
  timeoutMs = 120_000,
}: {
  imageDataUrlOrBase64: string;
  prompt: string;
  model: string;
  timeoutMs?: number;
}): Promise<{ provider: string; parsed: unknown; raw: unknown; modelUsed: string }> {
  const provider = normalizeProvider(process.env.IMAGE_ANALYZE_PROVIDER || "gemini");

  if (provider === "jdcloud" || provider === "jd-cloud") {
    const envModel = clean(process.env.JD_CLOUD_MODEL);
    const incoming = clean(model);
    const looksLikeGemini = /^gemini-/i.test(incoming);
    const modelUsed = envModel || (!looksLikeGemini ? incoming : "");
    if (!modelUsed) {
      throw new Error("JDCloud model not configured. Set JD_CLOUD_MODEL env var.");
    }
    return analyzeImageToStrictJsonViaJdcloud({ imageDataUrlOrBase64, prompt, model: modelUsed, timeoutMs });
  }

  if (provider === "otokapi" || provider === "otok-api") {
    const incoming = clean(model);
    const looksLikeGemini = /^gemini-/i.test(incoming);
    return analyzeImageToStrictJsonViaOpenAICompatible({
      imageDataUrlOrBase64,
      prompt,
      model: looksLikeGemini ? "" : incoming,
      timeoutMs,
    });
  }

  const resp = await analyzeViaGemini({ imageDataUrlOrBase64, prompt, model, timeoutMs });
  return { ...resp, modelUsed: model };
}
