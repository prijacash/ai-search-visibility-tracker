import { afterEach, describe, expect, it } from "vitest";
import { JsonFileRunStore } from "../src/lib/storage/json-file";
import { activeStoreKind, getStore } from "../src/lib/storage";
import { SupabaseRunStore, supabaseConfigFromEnv } from "../src/lib/storage/supabase";
import type { VisibilityRun } from "../src/lib/types";

const originalUrl = process.env.SUPABASE_URL;
const originalKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const originalFetch = globalThis.fetch;

function restoreEnv() {
  if (originalUrl === undefined) delete process.env.SUPABASE_URL;
  else process.env.SUPABASE_URL = originalUrl;
  if (originalKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  else process.env.SUPABASE_SERVICE_ROLE_KEY = originalKey;
  globalThis.fetch = originalFetch;
}

afterEach(restoreEnv);

function sampleRun(): VisibilityRun {
  return {
    version: 1,
    id: "2026-12-13T00-00-00-000Z",
    ranAt: "2026-12-13T00:00:00.000Z",
    mode: "live",
    business: {
      name: "Cedar & Tide Massage",
      city: "Westminster",
      region: "CA",
      category: "massage studio",
      website: "https://cedarandtidemassage.example",
      aliases: [],
    },
    engines: ["gemini"],
    results: [
      {
        questionId: "best-massage",
        question: "best massage near Westminster CA",
        engine: "gemini",
        answer: "An ungrounded answer.",
        mentioned: false,
        position: null,
        citedUrls: [],
        businesses: [],
        match: null,
        grounded: false,
        groundingNote: "Google Search grounding was unavailable (RESOURCE_EXHAUSTED). This answer is ungrounded and is not an AI-search baseline.",
        error: null,
      },
    ],
    searchBaseline: false,
    grounding: "ungrounded",
    groundingNote: "Gemini answered without Google Search grounding. This run is not an AI-search baseline.",
  };
}

describe("run storage", () => {
  it("stays on local JSON when Supabase is not configured", () => {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    expect(supabaseConfigFromEnv()).toBeNull();
    expect(activeStoreKind()).toBe("json");
    expect(getStore()).toBeInstanceOf(JsonFileRunStore);
  });

  it("refuses a half-configured Supabase setup", () => {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    expect(() => getStore()).toThrow(/both SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY/);
  });

  it("reads and writes runs through the Supabase REST API", async () => {
    const store = new SupabaseRunStore({
      url: "https://example.supabase.co",
      key: "service-role-test",
      table: "visibility_runs",
    });
    const saved = sampleRun();
    const requests: Array<{ url: string; method: string; authorization: string; body: unknown }> = [];

    globalThis.fetch = async (input, init) => {
      const method = init?.method ?? "GET";
      requests.push({
        url: String(input),
        method,
        authorization: String(new Headers(init?.headers).get("authorization")),
        body: init?.body ? JSON.parse(String(init.body)) : null,
      });
      if (method === "POST") return new Response("", { status: 201 });
      return new Response(JSON.stringify([{ payload: saved }]), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };

    const location = await store.saveRun(saved);
    const listed = await store.listRuns();

    expect(location).toBe("supabase://visibility_runs/2026-12-13T00-00-00-000Z");
    expect(requests[0].method).toBe("POST");
    expect(requests[0].url).toBe("https://example.supabase.co/rest/v1/visibility_runs");
    expect(requests[0].authorization).toBe("Bearer service-role-test");
    expect(requests[0].body).toMatchObject({ id: saved.id, mode: "live" });
    expect(listed).toHaveLength(1);
    expect(listed[0].searchBaseline).toBe(false);
    expect(listed[0].grounding).toBe("ungrounded");
    expect(requests.some((request) => JSON.stringify(request).includes("service-role-test") && request.method === "GET")).toBe(
      true,
    );
  });
});
