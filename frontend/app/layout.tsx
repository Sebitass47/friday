import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { DEFAULT_THEME, LIGHT_THEME_IDS } from "@/lib/themes";
import { SidebarProvider } from "@/components/layout/SidebarContext";
import SWRegister from "@/components/SWRegister";

export const metadata: Metadata = {
  title: "FRIDAY",
  metadataBase: new URL("https://sebitass47.com"),
  description: "Mi dinero, mis pendientes y mi día, en una sola app. Proyecto de Sebastián Martínez de la Rosa.",
  openGraph: { title: "FRIDAY", description: "My money, my to-dos and my day, in one app.", images: ["/landing/home.jpg"] },
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "FRIDAY",
  },
  themeColor: "#6B46E5",
  viewport: {
    width: "device-width",
    initialScale: 1,
    maximumScale: 1,
    userScalable: false,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem('friday-theme')||'${DEFAULT_THEME}';var l=${JSON.stringify(LIGHT_THEME_IDS)}.indexOf(t)>-1;var r=document.documentElement;r.classList.remove('dark','light');r.classList.add(l?'light':'dark');r.dataset.theme=t}catch(e){}` }} />
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" href="/icon-32.png" type="image/png" sizes="32x32" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Nunito:wght@500;600;700;800;900&family=Space+Grotesk:wght@300;400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body className="min-h-full flex flex-col font-sans bg-(--page) text-black dark:text-white transition-colors duration-300">
        <SWRegister />
        <ThemeProvider>
          <SidebarProvider>
            {children}
          </SidebarProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
