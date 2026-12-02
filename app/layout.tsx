import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { headers } from "next/headers";
import "./globals.css";

// Pastikan path import ini sesuai dengan lokasi file Anda
import { Providers } from "./Providers";
import Navbar from "@/components/Navbar";
import ChatBot from "@/components/ChatBot";

const inter = Inter({ subsets: ["latin"] });

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Agri App",
  description: "Aplikasi rantai pasok pertanian",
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
    <html lang="id" data-csp-nonce={nonce ? "active" : undefined}>
      <body className={inter.className}>
        <Providers>
          <Navbar />
          {children}
          <ChatBot />
        </Providers>
      </body>
    </html>
  );
}
