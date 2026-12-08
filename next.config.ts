import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep the JSON config and sample runs inside the server bundle on Vercel.
  outputFileTracingIncludes: {
    "/": ["./config/business.json", "./data/runs/**/*.json"],
    "/api/cron": ["./config/business.json", "./data/runs/**/*.json"],
  },
};

export default nextConfig;
