import { useRouteLoaderData } from "react-router";

import type { User } from "#/lib/context.ts";
import type { loader as rootLoader } from "#/root.tsx";

/**
 * The logged-in user, or null — from the root loader, so a view that only
 * wants to mark the reader's own row needs nothing from its own loader.
 */
export function useCurrentUser(): User | null {
  return useRouteLoaderData<typeof rootLoader>("root")?.user ?? null;
}
