import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { TrendingUp, Clock, CheckCircle, AlertCircle, LogOut } from 'lucide-react';
import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/AppSidebar';

import { NotificationBell } from '@/components/NotificationBell';
import { toast } from 'sonner';
import { Logo } from '@/components/Logo';

interface AnalyticsData {
  totalProperties: number;
  totalReports: number;
  completedReports: number;
  draftReports: number;
  avgCompletionTime: number;
}

const Analytics = () => {
  const navigate = useNavigate();
  const [analytics, setAnalytics] = useState<AnalyticsData>({
    totalProperties: 0,
    totalReports: 0,
    completedReports: 0,
    draftReports: 0,
    avgCompletionTime: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadAnalytics = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          navigate('/auth');
          return;
        }

        // Get user's organization
        const { data: profile } = await supabase
          .from('profiles')
          .select('org_id')
          .eq('id', user.id)
          .single();

        if (!profile) return;

        // Get properties count
        const { count: propertiesCount } = await supabase
          .from('properties')
          .select('*', { count: 'exact', head: true })
          .eq('org_id', profile.org_id);

        // Get reports analytics
        const { data: reports } = await supabase
          .from('reports')
          .select('status, created_at, finalized_at')
          .eq('org_id', profile.org_id);

        const completedReports = reports?.filter(r => r.status === 'finalized').length || 0;
        const draftReports = reports?.filter(r => r.status === 'draft').length || 0;

        // Calculate average completion time
        const completedWithTimes = reports?.filter(r => r.finalized_at && r.created_at) || [];
        const avgTime = completedWithTimes.length > 0
          ? completedWithTimes.reduce((acc, r) => {
              const start = new Date(r.created_at).getTime();
              const end = new Date(r.finalized_at!).getTime();
              return acc + (end - start);
            }, 0) / completedWithTimes.length / (1000 * 60 * 60) // Convert to hours
          : 0;

        setAnalytics({
          totalProperties: propertiesCount || 0,
          totalReports: reports?.length || 0,
          completedReports,
          draftReports,
          avgCompletionTime: Math.round(avgTime * 10) / 10,
        });
      } catch (error) {
        console.error('Error loading analytics:', error);
      } finally {
        setLoading(false);
      }
    };

    loadAnalytics();
  }, [navigate]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  const stats = [
    {
      label: 'Total Properties',
      value: analytics.totalProperties,
      icon: TrendingUp,
      color: 'text-primary',
    },
    {
      label: 'Total Reports',
      value: analytics.totalReports,
      icon: CheckCircle,
      color: 'text-accent',
    },
    {
      label: 'Completed Reports',
      value: analytics.completedReports,
      icon: CheckCircle,
      color: 'text-green-600',
    },
    {
      label: 'Draft Reports',
      value: analytics.draftReports,
      icon: AlertCircle,
      color: 'text-yellow-600',
    },
  ];

  const handleSignOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast.error('Error signing out');
    } else {
      navigate('/');
    }
  };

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
                  <Logo className="h-8 sm:h-10" />
                </div>
              </div>
              <div className="flex items-center gap-2 sm:gap-4">
                <NotificationBell />
                <Button variant="ghost" size="sm" onClick={handleSignOut} className="px-2 sm:px-3">
                  <LogOut className="h-4 w-4 sm:mr-2" />
                  <span className="hidden sm:inline">Sign Out</span>
                </Button>
              </div>
            </div>
          </header>

          <div className="flex-1 px-3 sm:px-4 lg:container lg:mx-auto py-4 sm:py-6 lg:py-8">
            <div className="space-y-4 sm:space-y-6 lg:space-y-8">
              <div>
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold mb-1 sm:mb-2">Analytics Dashboard</h1>
                <p className="text-sm sm:text-base text-muted-foreground">
                  Overview of your property management and inspection activities
                </p>
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-6">
                {stats.map((stat) => {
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

              {/* Performance Metrics */}
              <div className="grid sm:grid-cols-2 gap-3 sm:gap-4 lg:gap-6">
                <Card>
                  <CardHeader className="p-4 sm:p-6">
                    <CardTitle className="text-base sm:text-lg">Average Completion Time</CardTitle>
                    <CardDescription className="text-sm">Time from report creation to finalization</CardDescription>
                  </CardHeader>
                  <CardContent className="p-4 sm:p-6 pt-0">
                    <div className="flex items-center gap-3 sm:gap-4">
                      <Clock className="h-6 w-6 sm:h-8 sm:w-8 text-primary" />
                      <div>
                        <div className="text-xl sm:text-2xl lg:text-3xl font-bold">
                          {analytics.avgCompletionTime > 0 ? `${analytics.avgCompletionTime}h` : 'N/A'}
                        </div>
                        <p className="text-xs sm:text-sm text-muted-foreground">Average hours</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="p-4 sm:p-6">
                    <CardTitle className="text-base sm:text-lg">Completion Rate</CardTitle>
                    <CardDescription className="text-sm">Percentage of finalized reports</CardDescription>
                  </CardHeader>
                  <CardContent className="p-4 sm:p-6 pt-0">
                    <div className="flex items-center gap-3 sm:gap-4">
                      <CheckCircle className="h-6 w-6 sm:h-8 sm:w-8 text-green-600" />
                      <div>
                        <div className="text-xl sm:text-2xl lg:text-3xl font-bold">
                          {analytics.totalReports > 0
                            ? `${Math.round((analytics.completedReports / analytics.totalReports) * 100)}%`
                            : '0%'}
                        </div>
                        <p className="text-xs sm:text-sm text-muted-foreground">Reports completed</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </div>
      </div>
    </SidebarProvider>
  );
};

export default Analytics;
