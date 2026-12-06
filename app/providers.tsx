"use client";

import {
  QueryClient,
  QueryClientProvider,
  onlineManager,
} from "@tanstack/react-query";
import { SessionProvider } from "next-auth/react";
import { ThemeProvider } from "next-themes";
import { useState } from "react";
import { NetworkStatusProvider } from "@/hooks/useNetworkStatus";

export default function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            networkMode: "offlineFirst",
            retry: (failureCount) => {
              if (
                (typeof window !== "undefined" && !navigator.onLine) ||
                !onlineManager.isOnline()
              ) {
                return false;
              }
              return failureCount < 2;
            },
            refetchOnReconnect: true,
            refetchOnWindowFocus: () => onlineManager.isOnline(),
          },
        },
      })
  );

  return (
    <SessionProvider
      refetchInterval={5 * 60}
      refetchOnWindowFocus={true}
      refetchWhenOffline={false}
    >
      <QueryClientProvider client={queryClient}>
        <NetworkStatusProvider>
          <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
            {children}
          </ThemeProvider>
        </NetworkStatusProvider>
      </QueryClientProvider>
    </SessionProvider>
  );
}
