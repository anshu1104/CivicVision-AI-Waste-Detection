import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/providers/AuthProvider";
import { Toaster } from "@/components/ui/Toaster";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "CivicVision — AI Waste Detection",
  description:
    "AI-powered waste detection platform. Upload images and let our YOLO11n model identify waste objects in real time.",
  keywords: ["waste detection", "AI", "YOLO", "computer vision", "civic tech"],
  authors: [{ name: "CivicVision" }],
  openGraph: {
    title: "CivicVision — AI Waste Detection",
    description: "AI-powered waste detection for a cleaner environment.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable}>
      <body className={`${inter.className} antialiased bg-gray-950 text-gray-100 min-h-screen`}>
        <AuthProvider>
          {children}
          <Toaster />
        </AuthProvider>
      </body>
    </html>
  );
}
