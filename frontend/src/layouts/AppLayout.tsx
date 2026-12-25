import { ChartColumn, LayoutDashboard, LogOut, Mail, MailWarning, Settings, Users } from "lucide-react";
import { Suspense } from "react";
import { NavLink, Outlet } from "react-router";
import { Button } from "../components/Button";
import { Loading } from "../components/Feedback";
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
      <aside className="flex flex-col gap-4 border-b border-slate-200 bg-white p-4 md:sticky md:top-0 md:h-screen md:border-r md:border-b-0">
        <p className="text-lg font-semibold text-blue-700">OutreachIQ</p>
        <nav aria-label="Main" className="flex gap-1 overflow-x-auto md:flex-col">
          {links.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap text-slate-700 hover:bg-slate-100 aria-[current=page]:bg-blue-50 aria-[current=page]:text-blue-800"
            >
              <Icon aria-hidden className="size-4" />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center justify-between gap-2 md:mt-auto md:flex-col md:items-stretch">
          <p className="min-w-0 truncate text-sm text-slate-600">{me.data?.email}</p>
          <Button variant="secondary" busy={logout.isPending} onClick={() => logout.mutate()}>
            <LogOut aria-hidden className="size-4" />
            Sign out
          </Button>
        </div>
      </aside>
      <main id="main" className="mx-auto w-full max-w-6xl space-y-6 p-4 md:p-8">
        <Suspense fallback={<Loading />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
