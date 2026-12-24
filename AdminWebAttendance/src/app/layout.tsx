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

// The public address that shared-link previews load their image from. On Vercel,
// Next.js falls back to the project's production domain when this is unset.
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;

export const metadata: Metadata = {
  ...(siteUrl ? { metadataBase: new URL(siteUrl) } : {}),
  title: "Chomnenh Attendance — Admin Console",
  description:
    "Modern workforce attendance, shift scheduling, multi-branch geofencing, and analytics portal by Chomnenh.",
  // The card Telegram, Facebook, etc. show for a shared link. Its image is
  // opengraph-image.jpg, next to this file.
  openGraph: {
    type: "website",
    siteName: "Chomnenh",
    title: "Chomnenh Attendance | គ្រប់គ្រងវត្តមានបុគ្គលិក",
    description:
      "គ្រប់គ្រងវត្តមាន វេនការងារ សាខា និងរបាយការណ៍ ក្នុងកន្លែងតែមួយ។",
  },
  twitter: { card: "summary_large_image" },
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
