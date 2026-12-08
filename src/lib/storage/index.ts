import { JsonFileRunStore } from "./json-file";
import type { RunStore } from "./types";

export function getStore(): RunStore {
  return new JsonFileRunStore();
}

export { JsonFileRunStore } from "./json-file";
export { MemoryRunStore } from "./memory";
export type { RunStore } from "./types";
