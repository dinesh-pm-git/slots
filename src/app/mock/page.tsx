import { redirect } from "next/navigation";

import AppHeader from "@/components/app-header";
import MockAutoDisableToggle from "@/components/mock-auto-disable-toggle";
import MockBoard from "@/components/mock-board";
import { runNoMockSweepIfDue } from "@/lib/eod";
import { getSession } from "@/lib/session";
import { buildDateWindow, todayKey } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function MockPage() {
  const session = await getSession();
  if (!session) redirect("/");
  if (session.role !== "controller") redirect("/book");

  await runNoMockSweepIfDue().catch(() => {});

  return (
    <>
      <AppHeader role="controller" displayName={session.name} />
      <MockAutoDisableToggle />
      <MockBoard days={buildDateWindow()} today={todayKey()} />
    </>
  );
}
