import {
  RiBarChartBoxLine,
  RiDashboardLine,
  RiGroupLine,
  RiLogoutBoxRLine,
  RiMailCloseLine,
  RiMailSendLine,
  RiSettings3Line,
} from "@remixicon/react";
import { Suspense } from "react";
import { NavLink, Outlet } from "react-router";
import { Button } from "../components/Button";
import { Loading } from "../components/Feedback";
import { ConfirmEmail } from "../features/auth/ConfirmEmail";
import { useLogout, useMe } from "../features/auth/useAuth";

const links = [
  { to: "/", label: "Dashboard", Icon: RiDashboardLine },
  { to: "/campaigns", label: "Campaigns", Icon: RiMailSendLine },
  { to: "/recipients", label: "Recipients", Icon: RiGroupLine },
  { to: "/analytics", label: "Analytics", Icon: RiBarChartBoxLine },
  { to: "/failed", label: "Failed emails", Icon: RiMailCloseLine },
  { to: "/settings", label: "Settings", Icon: RiSettings3Line },
];

export function AppLayout() {
  const me = useMe();
  const logout = useLogout();
  return (
    <div className="min-h-screen md:grid md:grid-cols-[16rem_minmax(0,1fr)]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:rounded-lg focus:bg-background-primary-default focus:p-3">
        Skip to content
      </a>
      <aside className="m-2 flex flex-col gap-3 rounded-3xl bg-background-secondary-default p-3 md:sticky md:top-2 md:h-[calc(100vh-1rem)] md:gap-6 md:p-4">
        <p className="flex items-center gap-2.5 px-2 pt-1 text-headline-semibold text-text-primary">
          <img src="/favicon.svg" alt="" className="size-7 rounded-lg" />
          OutreachIQ
        </p>
        <nav aria-label="Main" className="-mx-1 flex gap-1 overflow-x-auto p-1 md:flex-col">
          {links.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-body-medium whitespace-nowrap text-text-secondary hover:bg-background-secondary-hover hover:text-text-primary aria-[current=page]:bg-background-primary-default aria-[current=page]:text-accent-600 aria-[current=page]:shadow-xs"
            >
              <Icon aria-hidden className="size-5" />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center justify-between gap-2 md:mt-auto md:flex-col md:items-stretch">
          <p className="min-w-0 truncate px-2.5 text-body-2-regular text-text-secondary">{me.data?.email}</p>
          <Button variant="secondary" icon={RiLogoutBoxRLine} busy={logout.isPending} onClick={() => logout.mutate()}>
            Sign out
          </Button>
        </div>
      </aside>
      <main id="main" className="mx-auto w-full max-w-6xl space-y-6 p-4 md:px-10 md:py-8">
        {me.data && <ConfirmEmail user={me.data} />}
        <Suspense fallback={<Loading />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
