export const isJsonObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const parseJsonResponse = async (resp: Response): Promise<unknown> => {
  const text = await resp.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

const clean = (value: unknown) => {
  if (typeof value === "string") return value.trim();
  if (value == null) return "";
  return String(value).trim();
};

const stripCodeFence = (text: string) => {
  const normalized = clean(text);
  if (!normalized) return "";
  const match = normalized.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (!match) return normalized;
  return clean(match[1]);
};

const removeTrailingCommas = (text: string) => text.replace(/,\s*([}\]])/g, "$1");

const extractBalancedJsonObject = (text: string) => {
  const source = String(text || "");
  let start = -1;
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = 0; i < source.length; i++) {
    const ch = source[i];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === "\"") {
        inString = false;
      }
      continue;
    }

    if (ch === "\"") {
      inString = true;
      continue;
    }

    if (ch === "{") {
      if (start < 0) start = i;
      depth += 1;
      continue;
    }

    if (ch === "}") {
      if (depth > 0) depth -= 1;
      if (start >= 0 && depth === 0) {
        return source.slice(start, i + 1);
      }
    }
  }

  return "";
};

const tryParseJson = (candidate: string): unknown => {
  const normalized = clean(candidate);
  if (!normalized) return null;
  try {
    return JSON.parse(normalized);
  } catch {
    try {
      return JSON.parse(removeTrailingCommas(normalized));
    } catch {
      return null;
    }
  }
};

export const parseStrictJsonFromTexts = (texts: string[]) => {
  const candidates = texts.map(clean).filter(Boolean);
  if (!candidates.length) {
    throw new Error("Model returned empty text response");
  }

  for (const item of candidates) {
    const direct = tryParseJson(item);
    if (direct) return direct;

    const unfenced = stripCodeFence(item);
    const parsedUnfenced = tryParseJson(unfenced);
    if (parsedUnfenced) return parsedUnfenced;

    const balanced = extractBalancedJsonObject(unfenced);
    const parsedBalanced = tryParseJson(balanced);
    if (parsedBalanced) return parsedBalanced;
  }

  const merged = clean(candidates.join("\n"));
  if (merged) {
    const directMerged = tryParseJson(merged);
    if (directMerged) return directMerged;
    const balancedMerged = extractBalancedJsonObject(merged);
    const parsedBalancedMerged = tryParseJson(balancedMerged);
    if (parsedBalancedMerged) return parsedBalancedMerged;
  }

  throw new Error("Failed to parse strict JSON from model response texts");
};

