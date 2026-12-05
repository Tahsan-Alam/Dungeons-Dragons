import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./appearance.css";
import "./ui/button-surfaces.css";
import "./ui/motion.css";
import {APPEARANCE_BOOTSTRAP} from "./ui/appearance";
import {ThemeProvider} from "./ui/Theme";

export const metadata: Metadata = {
  title: "Painted Realms",
  description: "A hand-drawn cooperative adventure. Play solo or gather a party of up to ten.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "black", title: "Painted Realms" },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
    apple: { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "contain",
  themeColor: "#141a23",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="paint" data-view-mode="2d" data-color-mode="light" data-color-preference="system" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{__html:APPEARANCE_BOOTSTRAP}}/></head>
      <body><ThemeProvider>{children}</ThemeProvider></body>
    </html>
  );
}
