import type { Metadata } from "next";
import { Inter, Kantumruy_Pro } from "next/font/google";
import { AppProviders } from "@/providers/AppProviders";
import { DEFAULT_THEME_STYLE, THEME_INIT_SCRIPT } from "@/lib/theme";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const kantumruy = Kantumruy_Pro({
  variable: "--font-kantumruy",
  subsets: ["khmer", "latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Chomnenh Attendance — Admin Console",
  description:
    "Modern workforce attendance, shift scheduling, multi-branch geofencing, and analytics portal by Chomnenh.",
  icons: {
    icon: "/assets/logo-hr.png",
    shortcut: "/assets/logo-hr.png",
    apple: "/assets/logo-hr.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-theme={DEFAULT_THEME_STYLE}
      className={`${inter.variable} ${kantumruy.variable} h-full antialiased`}
    >
      <head>
        {/* Applies the saved theme before first paint. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
