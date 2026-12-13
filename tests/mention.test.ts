import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/lib/config";
import { analyzeVisibility } from "../src/lib/mention";
import type { BusinessProfile } from "../src/lib/types";

const profile: BusinessProfile = loadConfig().business;

describe("mention detection", () => {
  it("matches the business name regardless of case and ampersand", () => {
    const lower = analyzeVisibility({
      answer: "People often book cedar and tide massage for longer sessions.",
      profile,
    });
    const upper = analyzeVisibility({
      answer: "CEDAR & TIDE MASSAGE is on the short list.",
      profile,
    });

    expect(lower.mentioned).toBe(true);
    expect(lower.match).toBe("name");
    expect(upper.mentioned).toBe(true);
    expect(upper.match).toBe("name");
  });

  it("matches a configured alias", () => {
    const result = analyzeVisibility({
      answer: "Try Harbor Stone Bodyworks for a quieter hour.",
      profile: { ...profile, aliases: ["Harbor Stone Bodyworks"] },
    });
    expect(result.mentioned).toBe(true);
    expect(result.match).toBe("alias");
  });

  it("matches the domain in a cited URL and in bare text", () => {
    const fromUrl = analyzeVisibility({
      answer: "A few Westminster studios come up.",
      citedUrls: ["https://www.cedarandtidemassage.example/book"],
      profile,
    });
    const fromText = analyzeVisibility({
      answer: "See cedarandtidemassage.example for the menu.",
      profile,
    });

    expect(fromUrl).toMatchObject({ mentioned: true, match: "domain" });
    expect(fromText).toMatchObject({ mentioned: true, match: "domain" });
  });

  it("does not treat a lookalike host as the business domain", () => {
    const result = analyzeVisibility({
      answer: "Another site ranked highly.",
      citedUrls: ["https://evilcedarandtidemassage.example.bad.com/"],
      profile,
    });
    expect(result.mentioned).toBe(false);
  });

  it("fuzzy-matches a one-character typo in the name", () => {
    const result = analyzeVisibility({
      answer: "Ceder & Tyde Massage has a calmer room.",
      profile,
    });
    expect(result.mentioned).toBe(true);
    expect(result.match).toBe("fuzzy");
  });

  it("does not match when the distinctive words are far apart", () => {
    const result = analyzeVisibility({
      answer: "The cedar studio has tide pools nearby and offers massage.",
      profile,
    });
    expect(result.mentioned).toBe(false);
  });

  it("does not treat a competitor as the tracked business", () => {
    const result = analyzeVisibility({
      answer: "1. Oak & Ember Bodywork — deep tissue. https://oakandember.example/",
      profile,
    });
    expect(result.mentioned).toBe(false);
    expect(result.businesses.map((business) => business.name)).toContain("Oak & Ember Bodywork");
  });

  it("reads position from a numbered list when the model omits JSON", () => {
    const result = analyzeVisibility({
      answer: [
        "A few local options:",
        "1. Oak & Ember Bodywork — deep tissue. https://oakandember.example/",
        "2. Cedar & Tide Massage — quieter sessions. https://cedarandtidemassage.example/",
      ].join("\n"),
      profile,
    });
    expect(result.mentioned).toBe(true);
    expect(result.position).toBe(2);
    expect(result.businesses.map((business) => business.name)).toEqual([
      "Oak & Ember Bodywork",
      "Cedar & Tide Massage",
    ]);
  });

  it("strips a JSON business list and keeps its order", () => {
    const result = analyzeVisibility({
      answer: [
        "Start with these rooms.",
        "```json",
        JSON.stringify({
          businesses: [
            { name: "Solace Hour Massage", position: 1, url: "https://solacehour.example/" },
            { name: "Cedar & Tide Massage", position: 2, url: null },
          ],
        }),
        "```",
      ].join("\n"),
      profile,
    });

    expect(result.answer).not.toContain("businesses");
    expect(result.mentioned).toBe(true);
    expect(result.position).toBe(2);
    expect(result.citedUrls).toContain("https://solacehour.example/");
  });

  it("matches the business when markdown emphasis or a link wraps the name", () => {
    const bold = analyzeVisibility({
      answer: "The top pick is **Cedar & Tide Massage**.",
      profile,
    });
    const underscore = analyzeVisibility({
      answer: "Locals mention __Cedar & Tide Massage__ for longer sessions.",
      profile,
    });
    const link = analyzeVisibility({
      answer: "See [Cedar & Tide Massage](https://cedarandtidemassage.example/book).",
      profile,
    });

    expect(bold).toMatchObject({ mentioned: true, match: "name" });
    expect(underscore).toMatchObject({ mentioned: true });
    expect(link.mentioned).toBe(true);
    expect(link.citedUrls).toContain("https://cedarandtidemassage.example/book");
    expect(link.businesses.map((business) => business.name)).toContain("Cedar & Tide Massage");
  });

  it("extracts competitor names from bold, underscores, bullets, and links", () => {
    const result = analyzeVisibility({
      answer: [
        "A few places come up:",
        "1. **Burke Williams** — day spa.",
        "* __Oak & Ember Bodywork__",
        "People also book [Marigold Hands Studio](https://marigoldhands.example/).",
      ].join("\n"),
      profile,
    });

    expect(result.mentioned).toBe(false);
    expect(result.businesses.map((business) => business.name)).toEqual([
      "Burke Williams",
      "Oak & Ember Bodywork",
      "Marigold Hands Studio",
    ]);
    expect(result.businesses[0].name).not.toContain("*");
    expect(result.businesses[2].url).toBe("https://marigoldhands.example/");
    expect(result.businesses[0].position).toBe(1);
  });
});
