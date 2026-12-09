import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

import { NotificationBell } from '@/components/NotificationBell';
import { OfflineIndicator } from '@/components/OfflineIndicator';
import { Logo } from '@/components/Logo';
import { supabase } from '@/integrations/supabase/client';
import { useActiveOrg } from '@/contexts/ActiveOrgContext';
import { useUserRole } from '@/hooks/useUserRole';
import { Home, Building2, FileText, LogOut, Sparkles } from 'lucide-react';
import { toast } from 'sonner';

export const AppHeader = () => {
  const { t } = useTranslation('common');
  const navigate = useNavigate();
  const { isDeveloper, orgs, activeOrgId, setActiveOrgId } = useActiveOrg();
  const { isAgent } = useUserRole();

  const handleSignOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast.error('Error signing out');
    } else {
      navigate('/');
    }
  };

  return (
    <header className="border-b bg-background/80 backdrop-blur-sm sticky top-0 z-50">
      <div className="px-3 sm:px-4 lg:container lg:mx-auto h-14 sm:h-16 flex items-center justify-between">
        <div className="flex items-center gap-3 sm:gap-6">
          <div className="flex items-center cursor-pointer" onClick={() => navigate('/dashboard')}>
            <Logo className="h-8 sm:h-10" />
          </div>
          <nav className="hidden md:flex items-center gap-1 sm:gap-2">
            <Button variant="ghost" size="sm" onClick={() => navigate('/dashboard')} className="h-9 px-2 sm:px-3">
              <Home className="h-4 w-4 sm:mr-2" />
              <span className="hidden lg:inline">{t('nav.dashboard')}</span>
            </Button>
            <Button variant="ghost" size="sm" onClick={() => navigate('/properties')} className="h-9 px-2 sm:px-3">
              <Building2 className="h-4 w-4 sm:mr-2" />
              <span className="hidden lg:inline">{t('nav.properties')}</span>
            </Button>
            <Button variant="ghost" size="sm" onClick={() => navigate('/templates')} className="h-9 px-2 sm:px-3">
              <FileText className="h-4 w-4 sm:mr-2" />
              <span className="hidden lg:inline">{t('nav.templates')}</span>
            </Button>
            {!isAgent && (
              <Button variant="ghost" size="sm" onClick={() => navigate('/ai-bulk-upload')} className="h-9 px-2 sm:px-3">
                <Sparkles className="h-4 w-4 sm:mr-2" />
                <span className="hidden lg:inline">{t('nav.aiUpload')}</span>
              </Button>
            )}
          </nav>
        </div>
        <div className="flex items-center gap-2 sm:gap-4">
          {isDeveloper && orgs.length > 0 && (
            <Select
              value={activeOrgId ?? ''}
              onValueChange={(v) => {
                setActiveOrgId(v);
                // Reload so all pages re-fetch under the newly selected org
                window.location.reload();
              }}
            >
              <SelectTrigger className="h-9 w-[180px] text-xs">
                <SelectValue placeholder="Select organisation" />
              </SelectTrigger>
              <SelectContent>
                {orgs.map((o) => (
                  <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <OfflineIndicator />
          <NotificationBell />
          <Button variant="ghost" size="sm" onClick={handleSignOut} className="px-2 sm:px-3">
            <LogOut className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">{t('nav.signOut')}</span>
          </Button>
        </div>
      </div>
    </header>
  );
};
