import { timingSafeEqual } from "node:crypto";

export function authorizeCron(authorizationHeader: string | null, secret: string | undefined): boolean {
  if (!secret || !authorizationHeader) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(authorizationHeader);
  if (expected.length !== received.length) return false;
  return timingSafeEqual(expected, received);
}
