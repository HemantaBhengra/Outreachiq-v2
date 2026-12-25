import { Navigate, Outlet, useLocation } from "react-router";
import { useIsSignedIn } from "../../lib/session";

/**
 * Sends visitors to the login page and remembers where they wanted to go. This
 * is only for convenience: the API checks the token on every request.
 */
export function PrivateRoute() {
  const location = useLocation();
  if (useIsSignedIn()) return <Outlet />;
  return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
}

/** Login and registration. Someone who is signed in continues to the app. */
export function PublicOnlyRoute() {
  const state = useLocation().state as { from?: string } | null;
  return useIsSignedIn() ? <Navigate to={state?.from ?? "/"} replace /> : <Outlet />;
}
