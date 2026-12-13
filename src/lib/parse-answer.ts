import type { ExtractedBusiness } from "./types";

const CONNECTORS = new Set(["&", "and", "of", "the", "for", "a", "an"]);

export function cleanUrl(value: string): string {
  return value.replace(/[),.;:]+$/g, "");
}

export function extractUrls(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s<>"')\]]+/gi) ?? [];
  return matches.map(cleanUrl);
}

export function uniqueUrls(urls: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const url of urls) {
    if (!url || !/^https?:\/\//i.test(url)) continue;
    const cleaned = cleanUrl(url);
    if (seen.has(cleaned)) continue;
    seen.add(cleaned);
    result.push(cleaned);
  }
  return result;
}

function sanitizeBusiness(item: unknown, index: number): ExtractedBusiness | null {
  if (!item || typeof item !== "object") return null;
  const record = item as { name?: unknown; position?: unknown; url?: unknown };
  const name = String(record.name ?? "").replace(/\s+/g, " ").trim();
  if (!name || name.length > 80 || name.split(" ").length > 8) return null;
  const position = Number(record.position);
  const url = typeof record.url === "string" && /^https?:\/\//i.test(record.url) ? cleanUrl(record.url) : null;
  return {
    name,
    position: Number.isFinite(position) && position > 0 ? Math.round(position) : index + 1,
    url,
  };
}

export function parseBusinessPayload(text: string): ExtractedBusiness[] {
  try {
    const parsed = JSON.parse(text) as { businesses?: unknown } | unknown[];
    const list = Array.isArray(parsed) ? parsed : parsed?.businesses;
    if (!Array.isArray(list)) return [];
    return list
      .map((item, index) => sanitizeBusiness(item, index))
      .filter((item): item is ExtractedBusiness => item !== null);
  } catch {
    return [];
  }
}

export function extractStructuredAnswer(raw: string): { answer: string; businesses: ExtractedBusiness[] } {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    return {
      answer: raw.replace(fenced[0], "").trim(),
      businesses: parseBusinessPayload(fenced[1]),
    };
  }

  const trailing = raw.match(/\{\s*"businesses"[\s\S]*\}\s*$/);
  if (trailing && trailing.index !== undefined) {
    const businesses = parseBusinessPayload(trailing[0]);
    if (businesses.length > 0) {
      return {
        answer: raw.slice(0, trailing.index).trim(),
        businesses,
      };
    }
  }

  return { answer: raw.trim(), businesses: [] };
}

/** Drop emphasis markers and keep the visible label of a markdown link. */
export function stripInlineMarkdown(value: string): string {
  return value
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\*\*|__/g, "")
    .replace(/^[*_]+|[*_]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function looksLikeBusinessName(name: string): boolean {
  const words = stripInlineMarkdown(name).split(" ").filter(Boolean);
  if (words.length < 2 || words.length > 6) return false;
  return words.every((word) => CONNECTORS.has(word.toLowerCase()) || /^[A-Z0-9]/.test(word));
}

export function parseNumberedBusinesses(answer: string): ExtractedBusiness[] {
  const found: ExtractedBusiness[] = [];
  for (const line of answer.split(/\r?\n/)) {
    const match = line.trim().match(/^(?:(\d+)[.)]|[-*])\s+(.+)$/);
    if (!match) continue;
    const body = match[2].trim();
    const urlMatch = body.match(/https?:\/\/[^\s<>"')\]]+/i);
    const url = urlMatch ? cleanUrl(urlMatch[0]) : null;
    const withoutUrl = urlMatch ? body.replace(urlMatch[0], "") : body;
    const name = stripInlineMarkdown(withoutUrl.split(/\s+[—–-]\s+/)[0].replace(/[.:;,]+$/g, ""));
    if (!looksLikeBusinessName(name)) continue;
    const position = match[1] ? Number(match[1]) : found.length + 1;
    found.push({ name, position, url });
  }
  return found;
}

/**
 * Names models wrap in bold, underscores, or markdown links instead of a plain list.
 * List parsing still supplies the position when the same name is also a bullet.
 */
export function parseMarkdownBusinesses(answer: string): ExtractedBusiness[] {
  const found: ExtractedBusiness[] = [];
  const links = answer.matchAll(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g);
  for (const match of links) {
    const name = stripInlineMarkdown(match[1]);
    if (!looksLikeBusinessName(name)) continue;
    found.push({ name, position: found.length + 1, url: cleanUrl(match[2]) });
  }

  const emphasis = answer.matchAll(/(?:\*\*|__)([^*\n][\s\S]*?)\1/g);
  for (const match of emphasis) {
    const name = stripInlineMarkdown(match[1]);
    if (!looksLikeBusinessName(name)) continue;
    found.push({ name, position: found.length + 1, url: null });
  }
  return found;
}
