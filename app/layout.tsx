import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Family Care Hub",
  description: "A private place to coordinate family care and future planning.",
  manifest: "/manifest.webmanifest",
  icons: { icon:"/care-icon-192.png", apple:"/care-icon-180.png" },
  appleWebApp: { capable:true, title:"Family Care", statusBarStyle:"default" },
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
