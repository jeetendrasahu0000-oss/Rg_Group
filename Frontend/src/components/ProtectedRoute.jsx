import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const ProtectedRoute = ({ children, allowedRoles = null }) => {
  const { user, loading, isAuthenticated } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-[#fff5f3] via-[#fdeee6] to-[#fffdf8]">
        <p className="text-sm text-[#790d16]">Checking your royal session...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    const loginPath = location.pathname.startsWith("/admin") ? "/admin/login" : "/login";
    return <Navigate to={loginPath} state={{ from: location.pathname }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user?.role)) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6 text-center">
        <div className="max-w-md rounded-3xl border border-[#790d16]/15 bg-white p-8 shadow-lg">
          <h1 className="text-2xl text-[#790d16]">Access Denied</h1>
          <p className="mt-2 text-sm text-[#33221c]/70">
            Your account role ({user?.role}) does not have permission to view
            this page.
          </p>
        </div>
      </div>
    );
  }

  return children;
};

export default ProtectedRoute;
