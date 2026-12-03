export const dynamic = "force-dynamic";

import { getServerSession } from "next-auth";
import { notFound } from "next/navigation";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { prisma } from "@/lib/prisma";
import { getRestaurantBalanceSummary } from "@/lib/restaurant-balance";
import {
  getPublicRestaurantMenuByUsername,
  getPublicRestaurants,
  getRestoranFinancialData,
} from "@/lib/restoran-data";
import { isValidUsername, safeDecodeUri } from "@/lib/security-validators";
import PublicMenuClient from "@/components/PublicMenuClient";

export default async function PublicRestaurantMenuPage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const decodedUsername = safeDecodeUri(username);

  if (!decodedUsername || !isValidUsername(decodedUsername.trim())) {
    notFound();
  }

  const [{ restaurant, menus }, allRestaurants, session] = await Promise.all([
    getPublicRestaurantMenuByUsername(decodedUsername),
    getPublicRestaurants(),
    getServerSession(authOptions),
  ]);

  if (!restaurant) {
    notFound();
  }

  const isOwner = Boolean(
    session &&
      session.user.role === "RESTAURANT" &&
      session.user.id === restaurant.id
  );
  const isRestaurantUser = Boolean(session && session.user.role === "RESTAURANT");

  // Ambil data menu lengkap jika pemilik, dan saldo pendapatan jika user login sebagai Restoran
  const [ownerData, balanceSummary] = await Promise.all([
    isOwner ? getRestoranFinancialData(session!.user.id) : Promise.resolve(null),
    isRestaurantUser
      ? getRestaurantBalanceSummary(prisma, session!.user.id)
      : Promise.resolve(null),
  ]);

  return (
    <PublicMenuClient
      restaurant={restaurant}
      menus={menus}
      allRestaurants={allRestaurants}
      isLoggedIn={Boolean(session)}
      defaultCustomerName={session?.user?.name || ""}
      isOwner={isOwner}
      ownerMenus={ownerData?.menus}
      ownerIngredients={ownerData?.ingredients}
      ownerIngredientUsages={ownerData?.menuIngredientUsages}
      isRestaurantUser={isRestaurantUser}
      restaurantBalance={balanceSummary?.availableBalance ?? 0}
    />
  );
}
