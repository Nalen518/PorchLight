import type { Metadata } from "next";
import { Inter_Tight, JetBrains_Mono } from "next/font/google";
import "./globals.css";

// Figma Foundations: Inter Tight for words, JetBrains Mono for labels, times and numbers.
const sans = Inter_Tight({ subsets: ["latin"], variable: "--cl-font-sans" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--cl-font-mono" });

export const metadata: Metadata = {
  title: "Porchlight",
  description: "Dad's medicines after hospital, in one calm place. Not medical advice.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${sans.variable} ${mono.variable}`}>
      <body className={sans.className}>{children}</body>
    </html>
  );
}
