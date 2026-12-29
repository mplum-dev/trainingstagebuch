import "@fontsource-variable/instrument-sans";
import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Providers } from "@/components/providers";
import "./globals.css";

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const metadata: Metadata = {
  title: { default: "Hausly", template: "%s · Hausly" },
  description: "Nachrichten, Schäden, Hausgeld und Fristen für Eigentümer und Hausverwaltungen in Europa.",
  manifest: `${base}/manifest.webmanifest`,
  icons: { icon: `${base}/icons/icon-192.png`, apple: `${base}/icons/icon-180.png` },
  appleWebApp: { capable: true, title: "Hausly", statusBarStyle: "default" },
};
export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f7f4ee" }, { media: "(prefers-color-scheme: dark)", color: "#0f1613" }],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Der Einmalcode für die Content-Security-Policy macht die Seiten dynamisch. Die statische Demo hat keinen Server.
  const nonce = process.env.DEMO_EXPORT === "true" ? undefined : ((await headers()).get("x-nonce") ?? undefined);
  return (
    <html lang="de" suppressHydrationWarning>
      <body><Providers nonce={nonce}>{children}</Providers></body>
    </html>
  );
}
