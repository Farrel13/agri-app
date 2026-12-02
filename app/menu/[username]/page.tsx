export const dynamic = "force-dynamic";

import { getServerSession } from "next-auth";
import { notFound } from "next/navigation";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import {
  getPublicRestaurantMenuByUsername,
  getPublicRestaurants,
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

  return (
    <PublicMenuClient
      restaurant={restaurant}
      menus={menus}
      allRestaurants={allRestaurants}
      isLoggedIn={Boolean(session)}
    />
  );
}
