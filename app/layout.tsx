import type { Metadata } from "next";
import "./globals.css";
import "./yokubo-theme.css";
import "./technology-theme.css";
import "./light-theme.css";
import "./control-refresh.css";
import { AppearanceProvider } from "./workspace/settings/appearance";

export const metadata: Metadata = {
  title: "YOKUBO",
  description: "Hospitality operations and AI agent platform",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body><AppearanceProvider />{children}</body>
    </html>
  );
}
