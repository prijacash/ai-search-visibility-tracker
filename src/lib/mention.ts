import {
  extractStructuredAnswer,
  extractUrls,
  parseMarkdownBusinesses,
  parseNumberedBusinesses,
  uniqueUrls,
} from "./parse-answer";
import type { BusinessProfile, ExtractedBusiness, MatchKind } from "./types";

const GENERIC_TOKENS = new Set([
  "the",
  "and",
  "for",
  "spa",
  "llc",
  "inc",
  "co",
  "company",
  "studio",
  "studios",
  "massage",
  "massages",
  "bodywork",
  "bodyworks",
  "wellness",
  "room",
  "rooms",
  "center",
  "centre",
  "centers",
  "day",
  "near",
  "best",
  "therapy",
  "therapeutic",
]);

const MATCH_RANK: Record<MatchKind, number> = {
  fuzzy: 1,
  alias: 2,
  name: 3,
  domain: 4,
};

export function normalizeName(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’.]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function websiteHost(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const host = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`).hostname
      .toLowerCase()
      .replace(/^www\./, "");
    return host.includes(".") && host.length >= 4 ? host : null;
  } catch {
    return null;
  }
}

export function levenshtein(left: string, right: string): number {
  if (left === right) return 0;
  if (left.length === 0) return right.length;
  if (right.length === 0) return left.length;

  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  let current = new Array<number>(right.length + 1);

  for (let i = 1; i <= left.length; i += 1) {
    current[0] = i;
    for (let j = 1; j <= right.length; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + cost);
    }
    [previous, current] = [current, previous];
  }

  return previous[right.length];
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function distinctiveTokens(name: string): string[] {
  return normalizeName(name)
    .split(" ")
    .filter((token) => token.length >= 3 && !GENERIC_TOKENS.has(token));
}

function tokenNear(word: string, token: string): boolean {
  if (word === token) return false;
  if (token.length < 4 || word.length < 4) return false;
  const distance = levenshtein(word, token);
  if (token.length >= 5) {
    return distance === 1 && Math.abs(word.length - token.length) <= 1;
  }
  return distance === 1 && word.length === token.length;
}

type TokenHit = "exact" | "fuzzy";

/**
 * Distinctive tokens must appear in order, with at most one word between them.
 * That catches "Cedar & Tide" without treating a distant "tide" as the same studio.
 */
function matchTokens(words: string[], tokens: string[]): TokenHit | null {
  if (tokens.length === 0) return null;
  if (tokens.length === 1) {
    const token = tokens[0];
    if (token.length < 5) return null;
    if (words.includes(token)) return "exact";
    return words.some((word) => tokenNear(word, token)) ? "fuzzy" : null;
  }

  const starts: Array<{ index: number; fuzzy: boolean }> = [];
  for (let index = 0; index < words.length; index += 1) {
    if (words[index] === tokens[0]) starts.push({ index, fuzzy: false });
    else if (tokenNear(words[index], tokens[0])) starts.push({ index, fuzzy: true });
  }

  for (const start of starts) {
    let cursor = start.index;
    let fuzzy = start.fuzzy;
    let ok = true;
    for (let tokenIndex = 1; tokenIndex < tokens.length; tokenIndex += 1) {
      const token = tokens[tokenIndex];
      let hit: { index: number; fuzzy: boolean } | null = null;
      for (let index = cursor + 1; index <= Math.min(words.length - 1, cursor + 2); index += 1) {
        if (words[index] === token) {
          hit = { index, fuzzy: false };
          break;
        }
        if (tokenNear(words[index], token)) {
          hit = { index, fuzzy: true };
          break;
        }
      }
      if (!hit) {
        ok = false;
        break;
      }
      fuzzy = fuzzy || hit.fuzzy;
      cursor = hit.index;
    }
    if (ok) return fuzzy ? "fuzzy" : "exact";
  }

  return null;
}

function hasPhrase(normalizedHaystack: string, name: string): boolean {
  const phrase = normalizeName(name);
  if (phrase.length < 3) return false;
  return new RegExp(`(?:^| )${escapeRegex(phrase)}(?: |$)`).test(normalizedHaystack);
}

function hostMatches(url: string, host: string): boolean {
  const candidate = websiteHost(url);
  if (!candidate) return false;
  return candidate === host || candidate.endsWith(`.${host}`);
}

function textHasHost(text: string, host: string): boolean {
  const escaped = host.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9-])(?:www\\.)?${escaped}([^a-z0-9.-]|$)`, "i").test(text);
}

function stronger(current: MatchKind | null, next: MatchKind | null): MatchKind | null {
  if (!next) return current;
  if (!current) return next;
  return MATCH_RANK[next] > MATCH_RANK[current] ? next : current;
}

export function matchProfile(
  text: string,
  urls: string[],
  profile: BusinessProfile,
): MatchKind | null {
  const host = websiteHost(profile.website);
  if (host && (urls.some((url) => hostMatches(url, host)) || textHasHost(text, host))) {
    return "domain";
  }

  const normalized = normalizeName(text);
  const words = normalized.length > 0 ? normalized.split(" ") : [];

  if (hasPhrase(normalized, profile.name)) return "name";
  for (const alias of profile.aliases) {
    if (hasPhrase(normalized, alias)) return "alias";
  }

  const nameTokens = matchTokens(words, distinctiveTokens(profile.name));
  if (nameTokens === "exact") return "name";

  let aliasExact = false;
  let aliasFuzzy = false;
  for (const alias of profile.aliases) {
    const hit = matchTokens(words, distinctiveTokens(alias));
    if (hit === "exact") aliasExact = true;
    if (hit === "fuzzy") aliasFuzzy = true;
  }
  if (aliasExact) return "alias";
  if (nameTokens === "fuzzy") return "fuzzy";
  if (aliasFuzzy) return "fuzzy";
  return null;
}

function mergeBusinesses(groups: ExtractedBusiness[][]): ExtractedBusiness[] {
  const merged: ExtractedBusiness[] = [];
  const seen = new Set<string>();
  for (const group of groups) {
    const ordered = [...group].sort((a, b) => a.position - b.position);
    for (const business of ordered) {
      const key = normalizeName(business.name);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      merged.push(business);
    }
  }
  return merged.map((business, index) => ({ ...business, position: index + 1 }));
}

export interface VisibilityAnalysis {
  answer: string;
  mentioned: boolean;
  position: number | null;
  citedUrls: string[];
  businesses: ExtractedBusiness[];
  match: MatchKind | null;
}

export function analyzeVisibility(input: {
  answer: string;
  citedUrls?: string[];
  businesses?: ExtractedBusiness[];
  profile: BusinessProfile;
}): VisibilityAnalysis {
  const structured = extractStructuredAnswer(input.answer);
  const businesses = mergeBusinesses([
    input.businesses ?? [],
    structured.businesses,
    parseNumberedBusinesses(structured.answer),
    parseMarkdownBusinesses(structured.answer),
  ]);
  const citedUrls = uniqueUrls([
    ...(input.citedUrls ?? []),
    ...extractUrls(structured.answer),
    ...businesses.map((business) => business.url),
  ]);

  let match: MatchKind | null = matchProfile(structured.answer, citedUrls, input.profile);
  let position: number | null = null;

  businesses.forEach((business, index) => {
    const businessMatch = matchProfile(business.name, business.url ? [business.url] : [], input.profile);
    if (!businessMatch) return;
    match = stronger(match, businessMatch);
    if (position === null) position = index + 1;
  });

  return {
    answer: structured.answer,
    mentioned: match !== null,
    position,
    citedUrls,
    businesses,
    match,
  };
}

export function isTrackedBusiness(
  name: string,
  url: string | null,
  profile: BusinessProfile,
): boolean {
  return matchProfile(name, url ? [url] : [], profile) !== null;
}
