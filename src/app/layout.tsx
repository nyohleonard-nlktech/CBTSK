import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { seminary } from "@/content/site";
import { siteUrl } from "@/lib/paths";
import "./globals.css";

// Fonts are served from our own site, so pages stay fast and make no request to Google.
const youngSerif = localFont({
  src: "../../node_modules/@fontsource/young-serif/files/young-serif-latin-400-normal.woff2",
  weight: "400",
  variable: "--font-young-serif",
});
const atkinson = localFont({
  src: "../../node_modules/@fontsource-variable/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2",
  weight: "200 800",
  variable: "--font-atkinson",
});

const title = `${seminary.name}, ${seminary.campus}`;
const description = "Theological training for pastors and Christian workers in Kumba, Cameroon. See programmes and entry requirements, and apply online.";

export const metadata: Metadata = {
  metadataBase: new URL(`${siteUrl}/`),
  title: { default: title, template: `%s | CBTS ${seminary.campus}` },
  description,
  openGraph: { title, description, type: "website", locale: "en_CM", siteName: title },
};

export const viewport: Viewport = { themeColor: "#341052" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${youngSerif.variable} ${atkinson.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="sr-only z-50 rounded-control bg-white p-3 font-bold text-crest focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
