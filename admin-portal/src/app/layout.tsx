import type { Metadata } from "next";
import "./fonts/space-grotesk.css";
import "./globals.css";
import "./owner-dashboard.css";

export const metadata: Metadata = {
  title: "Nexgen POS Cloud",
  description:
    "Store sales, sync health, daily closings, and audit monitoring.",
  icons: {
    icon: "/nexgen-box-logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
