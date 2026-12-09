import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useActiveOrg } from '@/contexts/ActiveOrgContext';

export type AppRole = 'owner' | 'manager' | 'agent' | 'inspector' | 'clerk' | 'tenant' | 'client' | 'developer';

export const useUserRole = () => {
  const [role, setRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileOrgId, setProfileOrgId] = useState<string | null>(null);
  const { activeOrgId } = useActiveOrg();

  useEffect(() => {
    const fetchUserRole = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          setRole(null);
          setLoading(false);
          return;
        }

        const { data: profile } = await supabase
          .from('profiles')
          .select('org_id')
          .eq('id', user.id)
          .single();

        if (profile) setProfileOrgId(profile.org_id);

        const { data: userRole } = await supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', user.id)
          .single();

        if (userRole) setRole(userRole.role as AppRole);
      } catch (error) {
        console.error('Error fetching user role:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchUserRole();
  }, []);

  const isDeveloper = role === 'developer';
  const isAdmin = role === 'owner' || role === 'manager' || isDeveloper;
  const hasElevatedRole = isAdmin; // backwards compat
  const isAgent = role === 'agent';
  const isClerk = role === 'clerk' || role === 'inspector';
  const isInspector = role === 'inspector';
  const isTenant = role === 'tenant';
  const isCustomer = role === 'client';
  const isClient = isCustomer; // backwards compat

  // For developers, the effective org is the one selected in the header switcher.
  const orgId = isDeveloper ? activeOrgId : profileOrgId;

  return {
    role,
    loading,
    orgId,
    isAdmin,
    hasElevatedRole,
    isAgent,
    isClerk,
    isInspector,
    isTenant,
    isCustomer,
    isClient,
    isDeveloper,
  };
};
