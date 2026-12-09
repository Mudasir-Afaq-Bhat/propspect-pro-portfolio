import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';

type Org = { id: string; name: string };

interface ActiveOrgContextValue {
  activeOrgId: string | null;
  setActiveOrgId: (id: string | null) => void;
  orgs: Org[];
  loading: boolean;
  isDeveloper: boolean;
}

const STORAGE_KEY = 'developer_active_org';

const ActiveOrgContext = createContext<ActiveOrgContextValue>({
  activeOrgId: null,
  setActiveOrgId: () => {},
  orgs: [],
  loading: true,
  isDeveloper: false,
});

export const ActiveOrgProvider = ({ children }: { children: ReactNode }) => {
  const [isDeveloper, setIsDeveloper] = useState(false);
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [activeOrgId, setActiveOrgIdState] = useState<string | null>(
    () => localStorage.getItem(STORAGE_KEY)
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          if (!cancelled) setLoading(false);
          return;
        }
        const { data: roleRow } = await supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', user.id)
          .eq('role', 'developer')
          .maybeSingle();
        const dev = !!roleRow;
        if (cancelled) return;
        setIsDeveloper(dev);
        if (dev) {
          const { data: orgsData } = await supabase
            .from('organizations')
            .select('id, name')
            .order('name');
          if (!cancelled && orgsData) setOrgs(orgsData);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const setActiveOrgId = (id: string | null) => {
    if (id) localStorage.setItem(STORAGE_KEY, id);
    else localStorage.removeItem(STORAGE_KEY);
    setActiveOrgIdState(id);
  };

  return (
    <ActiveOrgContext.Provider value={{ activeOrgId, setActiveOrgId, orgs, loading, isDeveloper }}>
      {children}
    </ActiveOrgContext.Provider>
  );
};

export const useActiveOrg = () => useContext(ActiveOrgContext);
