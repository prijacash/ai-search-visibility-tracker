import { JsonFileRunStore } from "./json-file";
import { SupabaseRunStore, supabaseConfigFromEnv } from "./supabase";
import type { RunStore } from "./types";

export type StoreKind = "json" | "supabase";

export function activeStoreKind(): StoreKind {
  return supabaseConfigFromEnv() ? "supabase" : "json";
}

export function getStore(): RunStore {
  const supabase = supabaseConfigFromEnv();
  if (supabase) return new SupabaseRunStore(supabase);
  return new JsonFileRunStore();
}

export { JsonFileRunStore } from "./json-file";
export { MemoryRunStore } from "./memory";
export { SupabaseRunStore, supabaseConfigFromEnv } from "./supabase";
export type { RunStore } from "./types";
