import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import "./checker.css";
import { PwaRegistrar } from "@/components/pwa";

export const metadata: Metadata = {
  title: {
    default: "ParasiteCheck — Free SEO Parasite & Backlink Checker",
    template: "%s · ParasiteCheck",
  },
  description: "Free, no-account parasite SEO and PBN backlink checks with explainable page evidence. Install ParasiteCheck on your phone or desktop.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icons/icon.svg", apple: "/icons/icon-192.png" },
};

export const viewport: Viewport = {
  themeColor: "#05080d",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="icon" href="/icons/icon.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/icons/icon-192.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="ParasiteCheck" />
        <meta name="mobile-web-app-capable" content="yes" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500;600&display=swap" rel="stylesheet" />
      </head>
      <body><div role="status" style={{background:"#665400",color:"white",padding:"10px 18px",textAlign:"center",fontSize:"14px"}}>Cloudflare preview: this is a snapshot. Changes here do not sync to the live app; do not use it for client work.</div><PwaRegistrar />{children}</body>
    </html>
  );
}
