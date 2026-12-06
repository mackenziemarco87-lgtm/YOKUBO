import type { Metadata } from "next";
import "./globals.css";
import "./yokubo-theme.css";
import "./yokubo-theme.css";

export const metadata: Metadata = {
  title: "YOKUBO",
  description: "Hospitality operations and AI agent platform",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

