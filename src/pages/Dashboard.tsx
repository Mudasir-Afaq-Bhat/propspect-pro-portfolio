import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

import { NotificationBell } from '@/components/NotificationBell';
import { FileText, Home, LogOut, Building2, ClipboardCheck, Calendar, BarChart3, Users, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { useUserRole } from '@/hooks/useUserRole';
import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/AppSidebar';
import { WorkflowMatrix } from '@/components/WorkflowMatrix';
import { ActivityFeed } from '@/components/ActivityFeed';
import { WorkflowStatsCards } from '@/components/WorkflowStatsCards';
import { Logo } from '@/components/Logo';

interface Profile {
  name: string;
  surname: string | null;
  email: string;
}

const Dashboard = () => {
  const { t } = useTranslation('common');
  const navigate = useNavigate();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const { hasElevatedRole, isInspector, isAgent, isAdmin, loading: roleLoading, orgId } = useUserRole();
  const [stats, setStats] = useState({
    properties: 0,
    reports: 0,
    completed: 0,
    scheduled: 0,
  });

  useEffect(() => {
    const loadProfile = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        
        if (!user) {
          navigate('/auth');
          return;
        }

        const { data: profileData } = await supabase
          .from('profiles')
          .select('name, surname, email')
          .eq('id', user.id)
          .single();

        if (profileData) {
          setProfile(profileData);
        }
      } catch (error: any) {
        console.error('Error loading profile:', error);
      } finally {
        setLoading(false);
      }
    };

    loadProfile();

    // Set up auth state listener
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        navigate('/auth');
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [navigate]);

  useEffect(() => {
    const loadStats = async () => {
      try {
        if (!orgId) {
          setStats({ properties: 0, reports: 0, completed: 0, scheduled: 0 });
          return;
        }

        const { data: { user } } = await supabase.auth.getUser();
        const agentScoped = isAgent && !isAdmin && user;

        // Properties count
        let propQ = supabase
          .from('properties')
          .select('*', { count: 'exact', head: true })
          .eq('org_id', orgId);
        if (agentScoped) propQ = propQ.eq('created_by', user!.id);
        const { count: propertiesCount } = await propQ;

        // Reports count
        let reportsQ = supabase
          .from('reports')
          .select('*', { count: 'exact', head: true })
          .eq('org_id', orgId);
        if (agentScoped) reportsQ = reportsQ.eq('created_by', user!.id);
        const { count: reportsCount } = await reportsQ;

        // Completed reports
        let completedQ = supabase
          .from('reports')
          .select('*', { count: 'exact', head: true })
          .eq('org_id', orgId)
          .eq('status', 'finalized');
        if (agentScoped) completedQ = completedQ.eq('created_by', user!.id);
        const { count: completedCount } = await completedQ;

        // Scheduled reports
        let scheduledQ = supabase
          .from('reports')
          .select('*', { count: 'exact', head: true })
          .eq('org_id', orgId)
          .not('scheduled_at', 'is', null);
        if (agentScoped) scheduledQ = scheduledQ.eq('created_by', user!.id);
        const { count: scheduledCount } = await scheduledQ;

        setStats({
          properties: propertiesCount || 0,
          reports: reportsCount || 0,
          completed: completedCount || 0,
          scheduled: scheduledCount || 0,
        });
      } catch (error) {
        console.error('Error loading stats:', error);
      }
    };

    loadStats();
  }, [orgId, isAgent, isAdmin]);

  const handleSignOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast.error('Error signing out');
    } else {
      navigate('/');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  const statsDisplay = [
    { label: t('dashboard.stats.properties'), value: stats.properties.toString(), icon: Building2, color: 'text-primary' },
    { label: t('dashboard.stats.reports'), value: stats.reports.toString(), icon: ClipboardCheck, color: 'text-accent' },
    { label: t('dashboard.stats.completed'), value: stats.completed.toString(), icon: FileText, color: 'text-success' },
    { label: t('dashboard.stats.scheduled'), value: stats.scheduled.toString(), icon: Calendar, color: 'text-warning' },
  ];

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-gradient-to-br from-background via-background to-secondary/10">
        <AppSidebar />
        
        <div className="flex-1 flex flex-col min-w-0">
          {/* Header */}
          <header className="border-b bg-background/80 backdrop-blur-sm sticky top-0 z-50">
            <div className="px-3 sm:px-4 lg:container lg:mx-auto h-14 sm:h-16 flex items-center justify-between">
              <div className="flex items-center gap-2 sm:gap-4">
                <SidebarTrigger />
                <div className="hidden sm:flex items-center cursor-pointer" onClick={() => navigate('/dashboard')}>
                  <Logo className="h-7 sm:h-8" />
                </div>
              </div>
              <div className="flex items-center gap-2 sm:gap-4">
                <NotificationBell />
                <Button variant="ghost" size="sm" onClick={handleSignOut} className="px-2 sm:px-3">
                  <LogOut className="h-4 w-4 sm:mr-2" />
                  <span className="hidden sm:inline">{t('nav.signOut')}</span>
                </Button>
              </div>
            </div>
          </header>

          {/* Main Content */}
          <main className="flex-1 px-3 sm:px-4 lg:container lg:mx-auto py-4 sm:py-6 lg:py-8">
            <div className="space-y-4 sm:space-y-6 lg:space-y-8">
              {/* Welcome Section */}
              <div>
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold mb-1 sm:mb-2">
                  {t('dashboard.welcome')}, {profile?.name || 'User'}!
                </h1>
                <p className="text-sm sm:text-base text-muted-foreground">
                  Here's an overview of your inspection activities
                </p>
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-6">
                {statsDisplay.map((stat) => {
                  const Icon = stat.icon;
                  return (
                    <Card key={stat.label} className="hover:shadow-lg transition-shadow">
                      <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3 sm:p-4 pb-1 sm:pb-2">
                        <CardTitle className="text-xs sm:text-sm font-medium text-muted-foreground">
                          {stat.label}
                        </CardTitle>
                        <Icon className={`h-4 w-4 sm:h-5 sm:w-5 ${stat.color}`} />
                      </CardHeader>
                      <CardContent className="p-3 sm:p-4 pt-0">
                        <div className="text-xl sm:text-2xl lg:text-3xl font-bold">{stat.value}</div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>

              {!(isAgent && !isAdmin) && (
                <>
                  {/* Workflow Stats by State */}
                  <div>
                    <h2 className="text-lg sm:text-xl font-semibold mb-3 sm:mb-4">Workflow Status</h2>
                    <WorkflowStatsCards />
                  </div>

                  {/* Workflow Matrix */}
                  <WorkflowMatrix />

                  {/* Activity Feed */}
                  <ActivityFeed />
                </>
              )}

              {/* Quick Actions */}
              <Card className="border-2 border-primary/20 bg-gradient-to-br from-primary/5 to-accent/5">
                <CardHeader className="p-4 sm:p-6">
                  <CardTitle className="text-base sm:text-lg">Quick Actions</CardTitle>
                  <CardDescription className="text-sm">
                    Get started with Propspect Pro's powerful features
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col sm:flex-row gap-3 sm:gap-4 p-4 sm:p-6 pt-0">
                  <Button onClick={() => navigate('/properties')} className="flex-1 h-10 sm:h-11 text-sm sm:text-base">
                    <Building2 className="h-4 w-4 mr-2" />
                    Add Property
                  </Button>
                  {!isAgent && (
                    <Button onClick={() => navigate('/ai-bulk-upload')} className="flex-1 h-10 sm:h-11 text-sm sm:text-base" variant="default">
                      <Sparkles className="h-4 w-4 mr-2" />
                      AI Upload
                    </Button>
                  )}
                </CardContent>
              </Card>
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
};

export default Dashboard;
