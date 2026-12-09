import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AccountSettings } from '@/components/AccountSettings';
import { OrganizationSettings } from '@/components/OrganizationSettings';
import { ThemeToggle } from '@/components/ThemeToggle';
import { NotificationsSettings } from '@/components/NotificationsSettings';
import { ProfileSettings } from '@/components/ProfileSettings';
import { useTranslation } from 'react-i18next';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useActiveOrg } from '@/contexts/ActiveOrgContext';

const Settings = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { isDeveloper, orgs, activeOrgId, setActiveOrgId } = useActiveOrg();

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex items-center gap-4 flex-wrap">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => navigate('/dashboard')}
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <h1 className="text-3xl font-bold">{t('settings.title')}</h1>
        {isDeveloper && orgs.length > 0 && (
          <div className="ml-auto flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Active organisation</span>
            <Select
              value={activeOrgId ?? ''}
              onValueChange={(v) => { setActiveOrgId(v); window.location.reload(); }}
            >
              <SelectTrigger className="h-9 w-[220px] text-xs">
                <SelectValue placeholder="Select organisation" />
              </SelectTrigger>
              <SelectContent>
                {orgs.map((o) => (
                  <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      <Tabs defaultValue="general" className="w-full">
        <TabsList className="w-full max-w-2xl flex sm:grid sm:grid-cols-4 overflow-x-auto justify-start sm:justify-stretch">
          <TabsTrigger value="general" className="flex-shrink-0">{t('settings.general')}</TabsTrigger>
          <TabsTrigger value="notifications" className="flex-shrink-0">{t('settings.notifications')}</TabsTrigger>
          <TabsTrigger value="organization" className="flex-shrink-0">{t('settings.organization')}</TabsTrigger>
          <TabsTrigger value="account" className="flex-shrink-0">{t('settings.account')}</TabsTrigger>
        </TabsList>

        <TabsContent value="general" className="space-y-6 max-w-2xl mt-6">
          <ThemeToggle />
          <ProfileSettings />
        </TabsContent>

        <TabsContent value="notifications" className="space-y-6 max-w-2xl mt-6">
          <NotificationsSettings />
        </TabsContent>

        <TabsContent value="organization" className="space-y-6 max-w-2xl mt-6">
          <OrganizationSettings />
        </TabsContent>

        <TabsContent value="account" className="space-y-6 max-w-2xl mt-6">
          <AccountSettings />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default Settings;
