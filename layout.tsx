import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "IPOmiss — Never miss an IPO",
  description: "Get timely last-day reminders for Indian IPO applications.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
