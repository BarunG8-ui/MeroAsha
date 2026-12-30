import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

function ProtectedRoute({
  allowedRoles,
  loginPath = "/login",
  unauthorizedPath = "/dashboard",
}) {
  const {
    user,
    isAuthenticated,
    loading,
  } = useAuth();

  if (loading) {
    return (
      <div style={{ padding: "30px", textAlign: "center" }}>
        Loading MeroAsha...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to={loginPath} replace />;
  }

  const userRole = String(user?.role || "").toUpperCase();

  const normalizedAllowedRoles = allowedRoles?.map((role) =>
    String(role).toUpperCase()
  );

  if (
    normalizedAllowedRoles &&
    !normalizedAllowedRoles.includes(userRole)
  ) {
    return <Navigate to={unauthorizedPath} replace />;
  }

  return <Outlet />;
}

export default ProtectedRoute;