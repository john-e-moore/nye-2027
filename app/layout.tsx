import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Stoop Years Eve",
  description: "Ring in 2027 with friends at The Moore Household on December 31, 2026.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
