import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: string[];
  redirectTo?: string;
}

export const ProtectedRoute = ({
  children,
  allowedRoles,
  redirectTo = '/auth',
}: ProtectedRouteProps) => {
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [userRole, setUserRole] = useState<string | null>(null);
  const location = useLocation();

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          setIsAuthenticated(false);
          setLoading(false);
          return;
        }
        setIsAuthenticated(true);
        const { data: roleData } = await supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', user.id)
          .single();
        if (roleData) setUserRole(roleData.role);
      } catch (error) {
        console.error('Error checking auth:', error);
        setIsAuthenticated(false);
      } finally {
        setLoading(false);
      }
    };
    checkAuth();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to={redirectTo} state={{ from: location }} replace />;
  }

  // Customers go to customer portal if they hit non-customer routes
  if (userRole === 'client' && allowedRoles && !allowedRoles.includes('client')) {
    return <Navigate to="/customer" replace />;
  }
  // Tenants stay in tenant portal
  if (userRole === 'tenant' && allowedRoles && !allowedRoles.includes('tenant')) {
    return <Navigate to="/tenant" replace />;
  }

  if (allowedRoles && userRole && !allowedRoles.includes(userRole)) {
    if (userRole === 'tenant') return <Navigate to="/tenant" replace />;
    if (userRole === 'client') return <Navigate to="/customer" replace />;
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
};

// Any signed-in staff (not customer/tenant)
export const StaffRoute = ({ children }: { children: React.ReactNode }) => (
  <ProtectedRoute allowedRoles={['owner', 'manager', 'agent', 'inspector', 'clerk', 'developer']}>
    {children}
  </ProtectedRoute>
);


export const TenantRoute = ({ children }: { children: React.ReactNode }) => (
  <ProtectedRoute allowedRoles={['tenant']}>{children}</ProtectedRoute>
);

export const CustomerRoute = ({ children }: { children: React.ReactNode }) => (
  <ProtectedRoute allowedRoles={['client']}>{children}</ProtectedRoute>
);

// Admin (Office) only — owner + manager + developer
export const AdminRoute = ({ children }: { children: React.ReactNode }) => (
  <ProtectedRoute allowedRoles={['owner', 'manager', 'developer']}>{children}</ProtectedRoute>
);

// Backwards compat alias
export const ElevatedRoute = AdminRoute;

// Agents + Admins (booking creation)
export const AgentRoute = ({ children }: { children: React.ReactNode }) => (
  <ProtectedRoute allowedRoles={['owner', 'manager', 'agent', 'developer']}>{children}</ProtectedRoute>
);

// Clerks (field) + Admins
export const ClerkRoute = ({ children }: { children: React.ReactNode }) => (
  <ProtectedRoute allowedRoles={['owner', 'manager', 'inspector', 'clerk', 'developer']}>
    {children}
  </ProtectedRoute>
);
