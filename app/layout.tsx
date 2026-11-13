import type { Metadata } from "next";
import { Anton, DM_Sans } from "next/font/google";
import { Footer } from "@/components/footer";
import { LenisProvider } from "@/components/lenis-provider";
import "./globals.css";


const anton = Anton({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-anton",
  display: "swap",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-dm",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Event By Manya",
  description:
    "Pick a seat, pay by QR, upload the screenshot. Verified bookings get a receipt.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${anton.variable} ${dmSans.variable} h-full`}
    >
      <link href="/logo.jpeg" rel="icon" />
      <body className="flex min-h-full flex-col">
        <LenisProvider />
        <main className="flex flex-1 flex-col">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
