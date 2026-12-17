import type { Metadata } from "next";
import "katex/dist/katex.min.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Paper2Colab — Research Paper to Google Colab Tutorial",
  description:
    "Synthesize structured, researcher-grade Google Colab tutorial notebooks from research paper PDFs using Google Gemini reasoning models.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-arc-bg text-arc-text font-sans antialiased selection:bg-arc-yellow selection:text-arc-bg">
        {children}
      </body>
    </html>
  );
}
