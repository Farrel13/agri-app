export const dynamic = "force-dynamic";

import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getRestaurantBalanceSummary } from "@/lib/restaurant-balance";
import PesananRestoranClient from "./PesananRestoranClient";

export default async function PesananRestoranPage() {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect("/login");
  }

  if (session.user.role !== "RESTAURANT") {
    redirect("/");
  }

  // Ambil daftar pesanan milik restoran yang sedang login dan saldo pendapatan menu
  const [orders, balanceSummary] = await Promise.all([
    prisma.order.findMany({
      where: { buyerId: session.user.id },
      include: {
        hub: { select: { id: true, name: true } },
        deliveryAddress: true,
        payment: true,
        items: {
          include: {
            product: {
              select: { id: true, name: true, unit: true, imageUrl: true },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    getRestaurantBalanceSummary(prisma, session.user.id),
  ]);

  return (
    <PesananRestoranClient
      initialOrders={orders}
      availableBalance={balanceSummary.availableBalance}
    />
  );
}
