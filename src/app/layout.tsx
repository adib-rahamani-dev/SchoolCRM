import type { Metadata } from "next";
import { JetBrains_Mono, Vazirmatn } from "next/font/google";
import "./globals.css";
import { ToastContainer } from "@/components/ToastProvider";

const vazirmatn = Vazirmatn({
  variable: "--font-vazirmatn",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "سامانه یکپارچه مدیریت آموزشی و آموزش آنلاین | مدرسه‌یار",
  description:
    "پلتفرم جامع مدیریت مدرسه، کلاس آنلاین، آزمون ضدتقلب، حضور و غیاب، برنامه هفتگی و صدور کارنامه رسمی با امنیت سطح سازمانی",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="fa"
      dir="rtl"
      className={`${vazirmatn.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#F6F5F1] text-[#141B24] font-sans selection:bg-[#0F6E5C]/15 selection:text-[#0F6E5C]">
        {children}
        <ToastContainer />
      </body>
    </html>
  );
}
