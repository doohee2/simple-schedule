import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import Providers from "./providers";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta-sans",
});

const beVietnamPro = Be_Vietnam_Pro({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-be-vietnam-pro",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export const metadata: Metadata = {
  title: "약속 잡기 - Appointment Booking",
  description: "Effortless Coordination PWA App",
  manifest: "/manifest.json",
  icons: {
    apple: "/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Simple Reader",
  },
  formatDetection: {
    telephone: false,
  },
  verification: {
    google: "WdxZQ1sGoma51XTaHhrfapOp64txalt2SBACCB7GOCY",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:FILL@0..1&icon_names=account_circle,add,arrow_back,arrow_downward,arrow_upward,cake,calendar_month,calendar_today,check,check_box,check_circle,chevron_left,chevron_right,close,cloud_off,computer,dark_mode,date_range,delete,directions_car,directions_run,edit,edit_note,error,event,event_busy,event_note,event_repeat,favorite,fitness_center,flight_takeoff,groups,home,light_mode,lightbulb,local_cafe,lock,login,logout,lunch_dining,medical_services,menu_book,payments,person_add,pets,progress_activity,ramen_dining,refresh,restaurant,save,school,search,settings,settings_ethernet,shopping_bag,sports_bar,star,sync,sync_problem,train,tune,update,view_column,volume_up,warning,work&display=block"
          rel="stylesheet"
        />
        <meta name="theme-color" content="#f8f9fa" media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content="#1a1c1e" media="(prefers-color-scheme: dark)" />
      </head>
      <body className={`${plusJakartaSans.variable} ${beVietnamPro.variable} bg-background text-on-background font-body-md antialiased min-h-screen relative overflow-hidden flex flex-col`}>
        {/* Background Layer Level 0 */}
        <div className="fixed inset-0 bg-surface dark:bg-[#1a1c1e] z-[-1]"></div>
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}
