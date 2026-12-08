import { describe, expect, it } from "vitest";
import { authorizeCron } from "../src/lib/cron-auth";

describe("cron authorization", () => {
  it("accepts only the bearer secret", () => {
    expect(authorizeCron("Bearer local-secret", "local-secret")).toBe(true);
    expect(authorizeCron("Bearer wrong", "local-secret")).toBe(false);
    expect(authorizeCron(null, "local-secret")).toBe(false);
    expect(authorizeCron("Bearer local-secret", undefined)).toBe(false);
    expect(authorizeCron("Bearer local-secret-extra", "local-secret")).toBe(false);
  });
});
