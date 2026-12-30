import type { NextConfig } from "next";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Keep `next dev` from writing AGENTS.md into the project.
  agentRules: false,
  images: {
    // Uploaded product images. Read at build time, so set the variable there too.
    remotePatterns: supabaseUrl ? [new URL("/storage/v1/object/public/**", supabaseUrl)] : [],
    localPatterns: [{ pathname: "/**", search: "" }],
  },
  experimental: {
    agentUpgrade: false,
    // Slightly above MAX_UPLOAD_BYTES to leave room for the form encoding.
    serverActions: { bodySizeLimit: "4400kb" },
  },
  // The Content Security Policy needs a nonce per request; see src/proxy.ts.
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=()",
          },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          ...(process.env.NODE_ENV === "production"
            ? [
                {
                  key: "Strict-Transport-Security",
                  value: "max-age=63072000; includeSubDomains",
                },
              ]
            : []),
        ],
      },
    ];
  },
};

export default nextConfig;
