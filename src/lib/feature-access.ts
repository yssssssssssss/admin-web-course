import type { SessionUser } from "@/lib/session";

export const USER_BONUS_ALLOWED_USERNAME = "Yolanda007";

export function canAccessUserBonus(session: SessionUser | null | undefined): boolean {
  return session?.username === USER_BONUS_ALLOWED_USERNAME;
}
