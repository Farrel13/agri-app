"use client";

import { signOut } from "next-auth/react";
import { useRouter } from "next/navigation";

export default function LogoutButton() {
  const router = useRouter();

  const handleLogout = async () => {
    await signOut({ redirect: false });
    router.refresh();
    window.location.replace("/login");
  };

  return (
    <button
      type="button"
      onClick={handleLogout}
      className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold px-3 py-1.5 rounded transition cursor-pointer"
    >
      Logout
    </button>
  );
}
