export class EngineRequestError extends Error {
  readonly status: number;
  readonly fatal: boolean;

  constructor(message: string, status: number, fatal: boolean) {
    super(message);
    this.name = "EngineRequestError";
    this.status = status;
    this.fatal = fatal;
  }
}

function errorMessage(payload: unknown, fallback: string): string {
  if (payload && typeof payload === "object" && "error" in payload) {
    const error = (payload as { error?: { message?: unknown; status?: unknown } }).error;
    const status = typeof error?.status === "string" ? error.status.trim() : "";
    const message = typeof error?.message === "string" ? error.message.trim() : "";
    const combined = [status, message].filter(Boolean).join(": ");
    if (combined) return combined.slice(0, 400);
  }
  return fallback.slice(0, 400);
}

export async function postJson(
  url: string,
  headers: Record<string, string>,
  body: unknown,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...headers,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(45_000),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Network request failed";
    throw new EngineRequestError(message.slice(0, 400), 0, false);
  }

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const fatal = response.status === 401 || response.status === 403;
    throw new EngineRequestError(
      errorMessage(parsed, text || response.statusText || "Request failed"),
      response.status,
      fatal,
    );
  }

  return parsed;
}
