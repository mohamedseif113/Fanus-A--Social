import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { getAppSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await getAppSession();
  const account =
    session.status === "ready"
      ? { fullName: session.fullName, organizationName: session.organizationName }
      : null;

  return <AppShell account={account}>{children}</AppShell>;
}
