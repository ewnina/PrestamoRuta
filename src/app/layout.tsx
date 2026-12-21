import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "LMS", template: "%s | LMS" },
  description: "Sistema de gestión de préstamos",
};

export const viewport: Viewport = {
  themeColor: "#343a40",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
