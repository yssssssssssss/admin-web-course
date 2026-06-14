export const CASE_UNDERLINE_STYLE =
  "text-decoration-line: underline; text-decoration-style: wavy; text-decoration-color: #8B0000";

const allowedTags = new Set(["p", "br", "strong", "b", "em", "i", "u", "ins", "ul", "ol", "li", "blockquote"]);
const newlineLikeTags = new Set(["p", "li", "blockquote"]);

const toStringValue = (value: unknown): string => (typeof value === "string" ? value : "");

const decodeHtmlEntities = (input: string): string => {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
};

const sanitizeCaseHtml = (inputHtml: string): string => {
  if (!inputHtml.trim()) return "";

  const cleaned = inputHtml
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<\s*(script|style)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(['"]).*?\1/gi, "")
    .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, "");

  const sanitized = cleaned.replace(/<\s*(\/?)\s*([a-zA-Z0-9-]+)([^>]*)>/g, (_full, slash, rawTagName) => {
    const tagName = String(rawTagName).toLowerCase();
    if (!allowedTags.has(tagName)) return "";

    if (slash) {
      if (tagName === "ins") return "</u>";
      return `</${tagName}>`;
    }

    if (tagName === "br") {
      return "<br />";
    }

    if (tagName === "u" || tagName === "ins") {
      return `<u style="${CASE_UNDERLINE_STYLE}">`;
    }

    return `<${tagName}>`;
  });

  return sanitized.trim();
};

const htmlToPlainText = (inputHtml: string): string => {
  if (!inputHtml.trim()) return "";

  let output = inputHtml;
  output = output.replace(/<br\s*\/?>/gi, "\n");

  newlineLikeTags.forEach((tagName) => {
    output = output.replace(new RegExp(`<\\/${tagName}>`, "gi"), "\n");
  });

  output = output.replace(/<[^>]+>/g, "");
  output = decodeHtmlEntities(output);

  return output
    .replace(/\u00a0/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};

export type NormalizedCaseContent = {
  content: string;
  content_html: string | null;
};

export const normalizeCaseContent = (rawContent: unknown, rawHtml: unknown): NormalizedCaseContent => {
  const plainText = toStringValue(rawContent).trim();
  const htmlInput = toStringValue(rawHtml).trim();

  if (!htmlInput) {
    return { content: plainText, content_html: null };
  }

  const sanitizedHtml = sanitizeCaseHtml(htmlInput);
  const derivedText = htmlToPlainText(sanitizedHtml);

  return {
    content: derivedText || plainText,
    content_html: sanitizedHtml || null,
  };
};

export const isMissingContentHtmlColumnError = (error: unknown): boolean => {
  const message =
    error instanceof Error ? error.message : typeof error === "string" ? error : "";
  const normalized = message.toLowerCase();
  if (!normalized.includes("content_html")) return false;

  return (
    normalized.includes("column") ||
    normalized.includes("schema cache") ||
    normalized.includes("could not find") ||
    normalized.includes("pgrst204")
  );
};
