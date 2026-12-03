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
import PublicMenuClient from "@/components/PublicMenuClient";

export default async function PublicRestaurantMenuPage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const decodedUsername = decodeURIComponent(username);

  const [{ restaurant, menus }, allRestaurants, session] = await Promise.all([
    getPublicRestaurantMenuByUsername(decodedUsername),
    getPublicRestaurants(),
    getServerSession(authOptions),
  ]);

  if (!restaurant) {
    notFound();
  }

  const isRestaurantUser = Boolean(session && session.user.role === "RESTAURANT");
  const isOwner = Boolean(isRestaurantUser && session?.user?.id === restaurant.id);
  const [balanceSummary, ownerData] = await Promise.all([
    isRestaurantUser && session?.user?.id
      ? getRestaurantBalanceSummary(prisma, session.user.id)
      : Promise.resolve(null),
    isOwner && session?.user?.id
      ? getRestoranFinancialData(session.user.id)
      : Promise.resolve(null),
  ]);

  return (
    <PublicMenuClient
      restaurant={restaurant}
      menus={menus}
      allRestaurants={allRestaurants}
      isLoggedIn={isRestaurantUser}
      isOwner={isOwner}
      ownerMenus={ownerData?.menus}
      ownerIngredients={ownerData?.ingredients}
      ownerIngredientUsages={ownerData?.menuIngredientUsages}
      defaultCustomerName={session?.user?.name || ""}
      restaurantBalance={balanceSummary?.availableBalance ?? 0}
    />
  );
}
