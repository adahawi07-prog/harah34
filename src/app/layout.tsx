import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Cairo, Tajawal } from "next/font/google";
import "./globals.css";
import UserMenu from "@/components/UserMenu";
import RegisterSW from "@/components/RegisterSW";

const cairo = Cairo({ subsets: ["arabic", "latin"], variable: "--font-cairo", weight: ["500", "700", "900"] });
const tajawal = Tajawal({ subsets: ["arabic", "latin"], variable: "--font-tajawal", weight: ["400", "500", "700"] });

export const metadata: Metadata = {
  title: "حارة 34 — من الحارة إلى كأس العالم",
  description: "منصة لاكتشاف مواهب كرة القدم في فرق الحواري بالمملكة، بإشراف مدربين سعوديين معتمدين.",
  appleWebApp: { capable: true, title: "حارة 34", statusBarStyle: "black-translucent" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = { themeColor: "#0e2a1f", width: "device-width", initialScale: 1 };

const nav = [
  { href: "/register", label: "سجّل فريقك" },
  { href: "/standings", label: "الترتيب" },
  { href: "/coach", label: "المدربون" },
  { href: "/scouts", label: "الكشّافون" },
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className={`${cairo.variable} ${tajawal.variable}`}>
      <body className="min-h-screen">
        <RegisterSW />
        <header className="bg-ink text-paper">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
            <Link href="/" className="font-display text-2xl font-black">
              حارة <span className="text-gold">34</span>
            </Link>
            <nav className="flex flex-wrap items-center gap-4 text-sm font-bold text-muted-dark">
              {nav.map((n) => (
                <Link key={n.href} href={n.href} className="hover:text-paper">
                  {n.label}
                </Link>
              ))}
              <UserMenu />
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
        <footer className="mx-auto max-w-5xl px-4 py-8 text-sm text-muted">
          حارة 34 · الطريق إلى كأس العالم 2034 ·{" "}
          <Link href="/apply" className="underline hover:text-ink">مدرب معتمد أو كشّاف؟ قدّم طلبك</Link>
        </footer>
      </body>
    </html>
  );
}
