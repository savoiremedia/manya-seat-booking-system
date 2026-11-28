import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Event By Manya — Stall Booking",
  description:
    "Pick an exhibition table, pay by QR, upload the screenshot. Verified bookings get an instant receipt.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full">
      <head>
        <link rel="icon" href="/logo.jpeg" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Outfit:wght@500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="flex min-h-full flex-col font-sans bg-background text-foreground antialiased">
        {children}
      </body>
    </html>
  );
}
