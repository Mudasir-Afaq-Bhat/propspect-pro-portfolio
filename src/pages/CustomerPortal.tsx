import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LogOut, FileText, Download } from 'lucide-react';
import { toast } from 'sonner';
import { Logo } from '@/components/Logo';
import { format } from 'date-fns';

interface CustomerReport {
  id: string;
  type: string;
  status: string;
  finalized_at: string | null;
  report_number: number | null;
  property: {
    address_line1: string;
    city: string;
  } | null;
}

const CustomerPortal = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [reports, setReports] = useState<CustomerReport[]>([]);
  const [name, setName] = useState<string>('');

  useEffect(() => {
    const load = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          navigate('/auth');
          return;
        }

        const { data: profile } = await supabase
          .from('profiles')
          .select('name')
          .eq('id', user.id)
          .single();
        if (profile) setName(profile.name);

        const { data, error } = await supabase
          .from('reports')
          .select('id, type, status, finalized_at, report_number, property:properties(address_line1, city)')
          .eq('status', 'finalized')
          .order('finalized_at', { ascending: false });

        if (error) throw error;
        setReports((data as any) ?? []);
      } catch (e: any) {
        console.error(e);
        toast.error(e.message ?? 'Failed to load reports');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [navigate]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/auth');
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="container mx-auto flex items-center justify-between px-3 sm:px-4 py-3 sm:py-4 gap-2">
          <Logo className="h-7 sm:h-8" />
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <span className="text-sm text-muted-foreground hidden md:block truncate">{name}</span>
            <Button variant="ghost" size="sm" onClick={handleSignOut} className="px-2 sm:px-3">
              <LogOut className="h-4 w-4 sm:mr-2" />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-3 sm:px-4 py-4 sm:py-8">
        <div className="mb-4 sm:mb-6">
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold">Your Reports</h1>
          <p className="text-muted-foreground">View and download your finalized inspection reports.</p>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
          </div>
        ) : reports.length === 0 ? (
          <Card>
            <CardContent className="py-16 text-center text-muted-foreground">
              <FileText className="h-12 w-12 mx-auto mb-3 opacity-40" />
              No finalized reports available yet.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4">
            {reports.map((r) => (
              <Card key={r.id}>
                <CardHeader>
                  <CardTitle className="text-lg">
                    {r.property ? `${r.property.address_line1}, ${r.property.city}` : 'Property'}
                  </CardTitle>
                  <CardDescription>
                    {r.type.replace('_', ' ')} · #{r.report_number ?? '—'} ·{' '}
                    {r.finalized_at ? format(new Date(r.finalized_at), 'dd MMM yyyy') : ''}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Button onClick={() => navigate(`/reports/${r.id}`)}>
                    <Download className="h-4 w-4 mr-2" /> View report
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

export default CustomerPortal;
