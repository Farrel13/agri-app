"use client";

import { SessionProvider, useSession } from "next-auth/react";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

function SessionWatcher() {
  const { status } = useSession();
  const pathname = usePathname();

  // 1. Tangani BFCache (Back-Forward Cache): Jika halaman dipanggil kembali dari cache browser setelah logout
  useEffect(() => {
    const handlePageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        window.location.reload();
      }
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, []);

  // 2. Client-side guard: jika user unauthenticated pada rute terlindungi, hard-replace ke /login agar Router Cache bersih
  useEffect(() => {
    const isProtectedRoute =
      pathname.startsWith("/petani") ||
      pathname.startsWith("/hub") ||
      pathname.startsWith("/restoran") ||
      pathname.startsWith("/admin");

    if (isProtectedRoute && status === "unauthenticated") {
      window.location.replace("/login");
    }
  }, [status, pathname]);

  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider refetchOnWindowFocus={true}>
      <SessionWatcher />
      {children}
    </SessionProvider>
  );
}
