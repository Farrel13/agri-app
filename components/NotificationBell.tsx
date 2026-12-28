"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  getUserNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "@/lib/notification-actions";
import { formatRelativeTime } from "@/lib/formatters";
import { useRouter } from "next/navigation";

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  linkUrl: string | null;
  createdAt: Date | string;
}

export default function NotificationBell() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const popoverRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const fetchNotifs = useCallback(async () => {
    try {
      const res = await getUserNotifications();
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch (e) {
      console.error(e);
    }
  }, []);

  useEffect(() => {
    let ignore = false;

    const runFetch = async () => {
      try {
        const res = await getUserNotifications();
        if (!ignore) {
          setNotifications(res.notifications);
          setUnreadCount(res.unreadCount);
        }
      } catch (e) {
        if (!ignore) {
          console.error(e);
        }
      }
    };

    runFetch();
    const interval = setInterval(runFetch, 15000); // Polling berkala 15 detik

    return () => {
      ignore = true;
      clearInterval(interval);
    };
  }, []);

  const handleItemClick = async (notif: NotificationItem) => {
    if (!notif.isRead) {
      await markNotificationAsRead(notif.id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    }
    popoverRef.current?.hidePopover();
    if (notif.linkUrl) {
      router.push(notif.linkUrl);
    }
  };

  const handleMarkAll = async () => {
    await markAllNotificationsAsRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
  };

  const getTypeLabel = (type: string) => {
    if (type === "PESANAN_BARU") return "Pesanan";
    if (type === "STATUS_PESANAN") return "Status";
    return "Info";
  };

  return (
    <div className="relative">
      <button
        type="button"
        popoverTarget="notification-popover"
        onClick={fetchNotifs}
        aria-label="Notifikasi"
        className="notif-trigger relative p-2 rounded-lg text-stone-600 hover:text-[#143628] hover:bg-[#F1EFE9] transition cursor-pointer"
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
          <path d="M10 2a6 6 0 00-6 6v3.586l-.707.707A1 1 0 004 14h12a1 1 0 00.707-1.707L16 11.586V8a6 6 0 00-6-6zm0 16a2 2 0 01-2-2h4a2 2 0 01-2 2z" />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 flex items-center justify-center min-w-4.5 h-4.5 px-1 text-[10px] font-bold text-white bg-rose-600 rounded-full">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      <div
        id="notification-popover"
        popover="auto"
        ref={popoverRef}
        className="w-[min(22rem,calc(100vw-1.5rem))] sm:w-96 max-w-[calc(100vw-1.5rem)] bg-white rounded-2xl border border-[#E5E2DA] shadow-xl overflow-hidden p-0"
      >
        <div className="p-3.5 border-b border-[#E5E2DA] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-sm text-stone-900">Notifikasi</span>
            {unreadCount > 0 && (
              <span className="text-xs bg-[#EBF1EC] text-[#143628] border border-[#C5D7CA] px-2 py-0.5 rounded-md font-semibold">
                {unreadCount} Baru
              </span>
            )}
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAll}
              className="text-xs text-[#143628] hover:underline font-semibold cursor-pointer"
            >
              Tandai semua dibaca
            </button>
          )}
        </div>

        <div className="max-h-[min(20rem,62dvh)] overflow-y-auto divide-y divide-[#E5E2DA]/60">
          {notifications.length === 0 ? (
            <div className="p-6 text-center text-stone-400 text-xs">
              Belum ada notifikasi aktivitas.
            </div>
          ) : (
            notifications.map((notif) => (
              <button
                key={notif.id}
                type="button"
                onClick={() => handleItemClick(notif)}
                className={`w-full text-left p-3.5 hover:bg-[#F7F6F2] transition cursor-pointer flex gap-3 ${
                  !notif.isRead ? "bg-[#EBF1EC]/50 font-medium" : "bg-white"
                }`}
              >
                <div className="pt-0.5">
                  <span className="text-[11px] text-stone-600 bg-[#F1EFE9] px-2 py-0.5 rounded-md font-medium">
                    {getTypeLabel(notif.type)}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-stone-900 truncate">{notif.title}</p>
                    {!notif.isRead && (
                      <span className="w-2 h-2 rounded-full bg-[#C68B2C] shrink-0 ml-2" />
                    )}
                  </div>
                  <p className="text-xs text-stone-500 line-clamp-2 mt-0.5">{notif.message}</p>
                  <span className="text-[11px] text-stone-400 mt-1 block">
                    {formatRelativeTime(notif.createdAt)}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
