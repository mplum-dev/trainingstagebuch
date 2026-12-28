import type { NextConfig } from "next";

// DEMO_EXPORT=true baut eine reine Demo aus statischen Dateien: ohne Server, ohne Konto, ohne KI.
// Die Server-Routen heißen *.ts und die Seiten *.tsx, deshalb fallen die Routen dann weg.
const demo = process.env.DEMO_EXPORT === "true";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  basePath,
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
  ...(demo
    ? { output: "export" as const, trailingSlash: true, pageExtensions: ["tsx"], distDir: ".next-demo" }
    : {
        async headers() {
          return [{
            source: "/:path*",
            headers: [
              { key: "X-Content-Type-Options", value: "nosniff" },
              { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
              { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
              { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
            ],
          }];
        },
      }),
};

export default nextConfig;
