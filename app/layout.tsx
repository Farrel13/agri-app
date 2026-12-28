import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Fraunces } from "next/font/google";
import { headers } from "next/headers";
import "./globals.css";

import { Providers } from "./Providers";
import Navbar from "@/components/Navbar";
import ChatBot from "@/components/ChatBot";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

export const dynamic = "force-dynamic";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "AgriApp · Ekosistem Rantai Pasok Pangan Terpadu",
  description:
    "Platform B2B rantai pasok pangan yang menghubungkan Petani Pemasok, Toko Hub kurasi mutu, dan Restoran secara transparan.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Baca x-nonce dari middleware agar setiap halaman (termasuk /login & /register)
  // dirender dinamis dengan nonce CSP yang cocok untuk semua skrip Next.js.
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <html
      lang="id"
      data-csp-nonce={nonce ? "active" : undefined}
      className={`${plusJakartaSans.variable} ${fraunces.variable}`}
    >
      <body className={`${plusJakartaSans.className} antialiased`}>
        <Providers>
          <Navbar />
          {children}
          <ChatBot />
        </Providers>
      </body>
    </html>
  );
}
