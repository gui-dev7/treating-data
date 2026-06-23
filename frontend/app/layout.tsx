import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Treating Data",
  description: "Ferramenta lógica para tratamento e análise de planilhas"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" data-theme="dark">
      <body>{children}</body>
    </html>
  );
}
