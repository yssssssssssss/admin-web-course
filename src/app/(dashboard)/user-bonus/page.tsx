import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/server-session";
import { canAccessUserBonus } from "@/lib/feature-access";
import UserBonusClient from "./UserBonusClient";

export default async function UserBonusPage() {
  const session = await getSessionUser();
  if (!session) {
    redirect("/login");
  }

  if (!canAccessUserBonus(session)) {
    redirect("/home");
  }

  return <UserBonusClient />;
}
