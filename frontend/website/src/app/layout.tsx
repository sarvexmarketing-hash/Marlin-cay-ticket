import type { Metadata } from "next";
import { Cinzel, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const sans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
});

const cinzel = Cinzel({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-cinzel",
});

export const metadata: Metadata = {
  title: "Marlin Cay — Live Waterfront Festival & Concierge Passes",
  description:
    "Enter a realm of sound, light, and waterfront gastronomy. Explore official pass tiers, connect with our concierge, and verify your QR pass.",
  icons: {
    icon: "/images/marlin-cay-logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${sans.variable} ${cinzel.variable} dark`}>
      <body className="min-h-screen bg-obsidian font-sans text-silver antialiased">
        {children}
      </body>
    </html>
  );
}
