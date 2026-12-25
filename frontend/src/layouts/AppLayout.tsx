import { ChartColumn, LayoutDashboard, LogOut, Mail, MailWarning, Settings, Users } from "lucide-react";
import { Suspense } from "react";
import { NavLink, Outlet } from "react-router";
import { Button } from "../components/Button";
import { Loading } from "../components/Feedback";
import { ConfirmEmail } from "../features/auth/ConfirmEmail";
import { useLogout, useMe } from "../features/auth/useAuth";

const links = [
  { to: "/", label: "Dashboard", Icon: LayoutDashboard },
  { to: "/campaigns", label: "Campaigns", Icon: Mail },
  { to: "/recipients", label: "Recipients", Icon: Users },
  { to: "/analytics", label: "Analytics", Icon: ChartColumn },
  { to: "/failed", label: "Failed emails", Icon: MailWarning },
  { to: "/settings", label: "Settings", Icon: Settings },
];

export function AppLayout() {
  const me = useMe();
  const logout = useLogout();
  return (
    <div className="min-h-screen md:grid md:grid-cols-[14rem_minmax(0,1fr)]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:bg-white focus:p-3">
        Skip to content
      </a>
      <aside className="flex flex-col gap-4 bg-green p-4 text-white md:sticky md:top-0 md:h-screen md:gap-8 md:px-3 md:py-6">
        <p className="px-3 font-serif text-xl">OutreachIQ</p>
        <nav aria-label="Main" className="flex gap-1 overflow-x-auto md:flex-col">
          {links.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className="flex items-center gap-3 rounded-sm px-3 py-2 text-sm whitespace-nowrap text-white/85 -outline-offset-2 outline-white hover:bg-white/10 aria-[current=page]:bg-white aria-[current=page]:font-medium aria-[current=page]:text-green"
            >
              <Icon aria-hidden className="size-4" />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center justify-between gap-2 md:mt-auto md:flex-col md:items-stretch">
          <p className="min-w-0 truncate px-3 text-sm text-white/85">{me.data?.email}</p>
          <Button variant="inverse" busy={logout.isPending} onClick={() => logout.mutate()}>
            <LogOut aria-hidden className="size-4" />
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
