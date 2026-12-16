import type { NextConfig } from "next";
import fs from "node:fs";
import path from "node:path";

type SiteRedirects = {
  canonicalOrigin?: string;
  aliasHosts?: string[];
};

function loadSiteJson(): SiteRedirects {
  try {
    const file = path.join(__dirname, "site.json");
    return JSON.parse(fs.readFileSync(file, "utf8")) as SiteRedirects;
  } catch {
    return {};
  }
}

/** Overlay publicEnv written by scripts/apply-site-config.mjs. Do not log values. */
function applySiteEnvFile() {
  try {
    const text = fs.readFileSync(path.join(__dirname, ".env.site.local"), "utf8");
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      if (!key || process.env[key] !== undefined) continue;
      let value = line.slice(eq + 1);
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        try {
          value = JSON.parse(value.startsWith("'") ? `"${value.slice(1, -1)}"` : value);
        } catch {
          value = value.slice(1, -1);
        }
      }
      process.env[key] = value;
    }
  } catch {
    // no overlay env file
  }
}

applySiteEnvFile();

const nextConfig: NextConfig = {
  poweredByHeader: false,

  // Silence the "multiple lockfiles" turbopack root warning.
  turbopack: {
    root: __dirname,
  },

  // Allow phones / other devices on the local WiFi to access Next.js dev resources
  // (HMR websocket, fast refresh, etc.) without getting the cross-origin block.
  // When testing on a phone, Next.js may warn with that device's LAN IP.
  // Add the IP here and restart `npm run dev`. Example: '10.0.1.6'
  allowedDevOrigins: [
    // '10.0.1.6',
  ],

  async redirects() {
    const site = loadSiteJson();
    const canonical = site.canonicalOrigin;
    const aliases = site.aliasHosts;
    if (!canonical || !aliases?.length) return [];

    let destOrigin: string;
    let canonicalHost: string;
    try {
      const url = new URL(canonical);
      destOrigin = url.origin;
      canonicalHost = url.host;
    } catch {
      return [];
    }

    return aliases
      .filter((host) => host && host !== canonicalHost)
      .flatMap((host) => [
        {
          source: "/",
          has: [{ type: "host" as const, value: host }],
          destination: destOrigin,
          permanent: true,
        },
        {
          source: "/:path*",
          has: [{ type: "host" as const, value: host }],
          destination: `${destOrigin}/:path*`,
          permanent: true,
        },
      ]);
  },

  // Basic security headers for production (Vercel). These are defense-in-depth.
  // A full CSP could be added later if you embed more third-party scripts.
  async headers() {
    const headers = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
      },
    ];
    if (process.env.VERCEL) {
      headers.push({
        key: "Strict-Transport-Security",
        value: "max-age=63072000; includeSubDomains",
      });
    }
    return [{ source: "/:path*", headers }];
  },
};

export default nextConfig;
