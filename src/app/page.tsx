import type { Metadata } from "next";
import { Dashboard } from "../components/dashboard";
import { getDashboard } from "../lib/dashboard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function generateMetadata(): Promise<Metadata> {
  const dashboard = await getDashboard();
  const prefix = dashboard.banner.tone === "live" ? "" : "Demo · ";
  return {
    title: `${prefix}AI Search Visibility`,
    description: `${dashboard.config.business.name} in ${dashboard.config.business.city}, ${dashboard.config.business.region}. Mention rate, competitors, and questions AI answers skip.`,
  };
}

export default async function HomePage() {
  const dashboard = await getDashboard();
  return (
    <Dashboard
      config={dashboard.config}
      banner={dashboard.banner}
      aggregates={dashboard.aggregates}
      runs={dashboard.runs}
      storageWarning={dashboard.storageWarning}
    />
  );
}
