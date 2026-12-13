import { afterEach, describe, expect, it } from "vitest";
import { askGemini } from "../src/lib/engines/gemini";

const originalFetch = globalThis.fetch;
const originalKey = process.env.GEMINI_API_KEY;

function quota(statusText: string, message: string, status = 429): Response {
  return new Response(JSON.stringify({ error: { status: statusText, message } }), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function answer(text: string, grounded: boolean): Response {
  return new Response(
    JSON.stringify({
      candidates: [
        {
          content: { parts: [{ text }] },
          ...(grounded
            ? {
                groundingMetadata: {
                  webSearchQueries: ["best massage"],
                  groundingChunks: [{ web: { uri: "https://cedarandtidemassage.example/" } }],
                },
              }
            : {}),
        },
      ],
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = originalKey;
});

describe("Gemini grounding fallback", () => {
  it("retries a 429 grounded call without search and marks the answer ungrounded", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const bodies: unknown[] = [];
    globalThis.fetch = async (_input, init) => {
      const body = JSON.parse(String(init?.body));
      bodies.push(body);
      if (bodies.length === 1) {
        return quota("RESOURCE_EXHAUSTED", "Resource has been exhausted (e.g. check quota).");
      }
      return answer("Try Cedar & Tide Massage.", false);
    };

    const result = await askGemini("best massage near Westminster CA");

    expect(bodies).toHaveLength(2);
    expect(bodies[0]).toMatchObject({ tools: [{ googleSearch: {} }] });
    expect(bodies[1]).not.toHaveProperty("tools");
    expect(result.grounded).toBe(false);
    expect(result.answer).toContain("Cedar & Tide Massage");
    expect(result.groundingNote).toMatch(/ungrounded/i);
    expect(result.groundingNote).toMatch(/not an AI-search baseline/);
    expect(result.groundingNote).toMatch(/RESOURCE_EXHAUSTED/);
  });

  it("reports a real quota error when the ungrounded retry is also rejected", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    let calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      return quota("RESOURCE_EXHAUSTED", "Quota exceeded for gemini-3.5-flash-lite.");
    };

    await expect(askGemini("best massage near Westminster CA")).rejects.toThrow(/RESOURCE_EXHAUSTED/);
    expect(calls).toBe(2);
  });

  it("does not hide a non-quota failure behind an ungrounded answer", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    let calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      return quota("INTERNAL", "Backend error", 500);
    };

    await expect(askGemini("best massage near Westminster CA")).rejects.toThrow(/500|INTERNAL|Backend error/);
    expect(calls).toBe(1);
  });

  it("keeps a grounded answer as a search baseline", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    globalThis.fetch = async () => answer("Grounded answer about local studios.", true);

    const result = await askGemini("best massage near Westminster CA");

    expect(result.grounded).toBe(true);
    expect(result.groundingNote).toBeNull();
    expect(result.citedUrls).toContain("https://cedarandtidemassage.example/");
  });
});
