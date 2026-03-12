import { Navigate, useLocation } from "react-router-dom";

import { useAuth } from "./AuthContext";

export function RequireAuth(props: { children: React.ReactNode }) {
  const auth = useAuth();
  const location = useLocation();

  if (auth.booting) {
    return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;
  }

  if (!auth.user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <>{props.children}</>;
}

