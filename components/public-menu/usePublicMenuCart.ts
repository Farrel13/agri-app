"use client";

import { useEffect, useMemo, useState } from "react";
import { sanitizePlainText } from "@/lib/security-validators";
import type { PublicRestaurantMenuItem } from "@/lib/restaurant-finance";
import type { PublicCartItem } from "./types";

export function usePublicMenuCart(params: {
  restaurantUsername: string;
  restaurantName: string;
  menus: PublicRestaurantMenuItem[];
  customerName: string;
  tableOrNote: string;
  onNotify: (msg: { type: "success" | "error"; text: string }) => void;
}) {
  const {
    restaurantUsername,
    restaurantName,
    menus,
    customerName,
    tableOrNote,
    onNotify,
  } = params;
  const cartStorageKey = `agri_app_public_menu_cart_${restaurantUsername}`;

  const [cart, setCart] = useState<PublicCartItem[]>([]);
  const [customQtyMap, setCustomQtyMap] = useState<Record<string, string>>({});

  useEffect(() => {
    try {
      const saved = localStorage.getItem(cartStorageKey);
      if (saved) {
        const parsed: PublicCartItem[] = JSON.parse(saved);
        const synced = parsed
          .map((ci) => {
            const latest = menus.find((m) => m.id === ci.menu.id);
            return latest && ci.quantity > 0
              ? { menu: latest, quantity: ci.quantity }
              : null;
          })
          .filter((item): item is PublicCartItem => Boolean(item));
        queueMicrotask(() => setCart(synced));
      }
    } catch {
      // Abaikan error localStorage
    }
  }, [cartStorageKey, menus]);

  const updateCartAndPersist = (nextCart: PublicCartItem[]) => {
    setCart(nextCart);
    try {
      localStorage.setItem(cartStorageKey, JSON.stringify(nextCart));
    } catch {
      // Abaikan error localStorage
    }
  };

  const addToCart = (menu: PublicRestaurantMenuItem, qtyToAdd = 1) => {
    if (menu.stock <= 0) {
      onNotify({
        type: "error",
        text: `Stok "${menu.name}" sedang habis (0 ${menu.yieldUnit || "porsi"}).`,
      });
      return;
    }
    const cleanAdd = Math.max(1, Math.floor(qtyToAdd));
    const existing = cart.find((c) => c.menu.id === menu.id);
    const currentQty = existing ? existing.quantity : 0;
    if (currentQty >= menu.stock) {
      onNotify({
        type: "error",
        text: `Seluruh stok tersedia (${menu.stock} ${menu.yieldUnit || "porsi"}) untuk "${menu.name}" sudah ada di keranjang.`,
      });
      return;
    }
    const nextQty = Math.min(menu.stock, currentQty + cleanAdd);
    const nextCart = existing
      ? cart.map((c) => (c.menu.id === menu.id ? { ...c, quantity: nextQty } : c))
      : [...cart, { menu, quantity: nextQty }];
    updateCartAndPersist(nextCart);
    if (currentQty + cleanAdd > menu.stock) {
      onNotify({
        type: "error",
        text: `Jumlah untuk "${menu.name}" disesuaikan ke seluruh stok tersedia (${menu.stock} ${menu.yieldUnit || "porsi"}).`,
      });
    }
  };

  const buyAllMenuStock = (menu: PublicRestaurantMenuItem) => {
    if (menu.stock <= 0) {
      onNotify({ type: "error", text: `Stok "${menu.name}" sedang habis.` });
      return;
    }
    const existing = cart.find((c) => c.menu.id === menu.id);
    const nextCart = existing
      ? cart.map((c) =>
          c.menu.id === menu.id ? { ...c, quantity: menu.stock } : c
        )
      : [...cart, { menu, quantity: menu.stock }];
    updateCartAndPersist(nextCart);
    setCustomQtyMap((prev) => ({ ...prev, [menu.id]: String(menu.stock) }));
    onNotify({
      type: "success",
      text: `Seluruh stok "${menu.name}" (${menu.stock} ${menu.yieldUnit || "porsi"}) dimasukkan ke pesanan.`,
    });
  };

  const updateQuantity = (menuId: string, nextQty: number) => {
    if (isNaN(nextQty) || nextQty <= 0) {
      updateCartAndPersist(cart.filter((c) => c.menu.id !== menuId));
      return;
    }
    const target = cart.find((c) => c.menu.id === menuId);
    const maxAllowed = target
      ? Math.max(1, target.menu.stock)
      : Math.floor(nextQty);
    const clamped = Math.min(maxAllowed, Math.floor(nextQty));
    updateCartAndPersist(
      cart.map((c) => (c.menu.id === menuId ? { ...c, quantity: clamped } : c))
    );
  };

  const totalPortions = cart.reduce((sum, item) => sum + item.quantity, 0);
  const totalAmount = cart.reduce(
    (sum, item) => sum + item.menu.sellingPrice * item.quantity,
    0
  );

  const formattedOrderText = useMemo(() => {
    const safeName = sanitizePlainText(customerName, 80);
    const safeNote = sanitizePlainText(tableOrNote, 120);
    return [
      `Pesanan Menu — ${restaurantName}`,
      safeName ? `Pemesan: ${safeName}` : null,
      safeNote ? `Meja/Catatan: ${safeNote}` : null,
      "---",
      ...cart.map(
        (item) =>
          `• ${item.menu.name} x${item.quantity} = Rp ${(
            item.menu.sellingPrice * item.quantity
          ).toLocaleString("id-ID")}`
      ),
      "---",
      `Total (${totalPortions} porsi): Rp ${totalAmount.toLocaleString("id-ID")}`,
    ]
      .filter(Boolean)
      .join("\n");
  }, [cart, customerName, restaurantName, tableOrNote, totalAmount, totalPortions]);

  return {
    cart,
    customQtyMap,
    setCustomQtyMap,
    updateCartAndPersist,
    addToCart,
    buyAllMenuStock,
    updateQuantity,
    totalPortions,
    totalAmount,
    formattedOrderText,
  };
}
