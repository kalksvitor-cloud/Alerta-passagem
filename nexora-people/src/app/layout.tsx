import type { Metadata, Viewport } from "next";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import { ToastProvider } from "@/components/ui";

export const metadata: Metadata = { title: "Nexora People", description: "Quadro de vagas, contratação inteligente e vale-transporte" };
export const viewport: Viewport = { themeColor: "#101E33", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body><ToastProvider>{children}</ToastProvider></body>
    </html>
  );
}
