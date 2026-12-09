import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowLeft, Calendar as CalendarIcon, Plus } from 'lucide-react';
import { toast } from 'sonner';

interface Property {
  id: string;
  address_line1: string;
  city: string;
}

interface ScheduledReport {
  id: string;
  scheduled_at: string;
  type: string;
  property: {
    address_line1: string;
    city: string;
  };
}

const Schedule = () => {
  const navigate = useNavigate();
  const [properties, setProperties] = useState<Property[]>([]);
  const [scheduledReports, setScheduledReports] = useState<ScheduledReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [formData, setFormData] = useState({
    propertyId: '',
    type: 'check_in' as 'check_in' | 'check_out',
    scheduledDate: '',
    scheduledTime: '',
    assignedUserId: '',
  });
  const [teamMembers, setTeamMembers] = useState<Array<{ id: string; name: string }>>([]);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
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

      // Load properties
      const { data: propertiesData } = await supabase
        .from('properties')
        .select('id, address_line1, city')
        .eq('org_id', profile.org_id)
        .order('address_line1');

      setProperties(propertiesData || []);

      // Load scheduled reports
      const { data: reportsData } = await supabase
        .from('reports')
        .select(`
          id,
          scheduled_at,
          type,
          property:properties(address_line1, city)
        `)
        .eq('org_id', profile.org_id)
        .not('scheduled_at', 'is', null)
        .gte('scheduled_at', new Date().toISOString())
        .order('scheduled_at');

      setScheduledReports(reportsData || []);
    } catch (error) {
      console.error('Error loading data:', error);
      toast.error('Failed to load schedule data');
    } finally {
      setLoading(false);
    }
  };

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: profile } = await supabase
        .from('profiles')
        .select('org_id')
        .eq('id', user.id)
        .single();

      if (!profile) return;

      const scheduledAt = new Date(`${formData.scheduledDate}T${formData.scheduledTime}`);

      const { error } = await supabase.from('reports').insert({
        org_id: profile.org_id,
        property_id: formData.propertyId,
        type: formData.type,
        status: 'draft',
        assigned_user_id: formData.assignedUserId || user.id,
        scheduled_at: scheduledAt.toISOString(),
        created_by: user.id,
      });

      if (error) throw error;

      toast.success('Inspection scheduled successfully');
      setDialogOpen(false);
      setFormData({
        propertyId: '',
        type: 'check_in',
        scheduledDate: '',
        scheduledTime: '',
        assignedUserId: '',
      });
      loadData();
    } catch (error: any) {
      console.error('Error scheduling inspection:', error);
      toast.error('Failed to schedule inspection');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-8">
        <div className="mb-6">
          <Button variant="ghost" onClick={() => navigate('/dashboard')}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Dashboard
          </Button>
        </div>

        <div className="space-y-8">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-3xl font-bold mb-2">Inspection Schedule</h1>
              <p className="text-muted-foreground">
                Manage and schedule upcoming property inspections
              </p>
            </div>
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button>
                  <Plus className="h-4 w-4 mr-2" />
                  Schedule Inspection
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Schedule New Inspection</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSchedule} className="space-y-4">
                  <div>
                    <Label htmlFor="property">Property</Label>
                    <Select
                      value={formData.propertyId}
                      onValueChange={(value) =>
                        setFormData({ ...formData, propertyId: value })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select property" />
                      </SelectTrigger>
                      <SelectContent>
                        {properties.map((property) => (
                          <SelectItem key={property.id} value={property.id}>
                            {property.address_line1}, {property.city}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="type">Inspection Type</Label>
                    <Select
                      value={formData.type}
                      onValueChange={(value: 'check_in' | 'check_out') =>
                        setFormData({ ...formData, type: value })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="check_in">Check In</SelectItem>
                        <SelectItem value="check_out">Check Out</SelectItem>
                        <SelectItem value="technical_machinery">Technical Machinery</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="assignedUser">Assign Inspector (Optional)</Label>
                    <Select
                      value={formData.assignedUserId}
                      onValueChange={(value) =>
                        setFormData({ ...formData, assignedUserId: value })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select inspector" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="">Assign to myself</SelectItem>
                        {teamMembers.map((member) => (
                          <SelectItem key={member.id} value={member.id}>
                            {member.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="date">Date</Label>
                    <Input
                      id="date"
                      type="date"
                      value={formData.scheduledDate}
                      onChange={(e) =>
                        setFormData({ ...formData, scheduledDate: e.target.value })
                      }
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="time">Time</Label>
                    <Input
                      id="time"
                      type="time"
                      value={formData.scheduledTime}
                      onChange={(e) =>
                        setFormData({ ...formData, scheduledTime: e.target.value })
                      }
                      required
                    />
                  </div>
                  <Button type="submit" className="w-full">
                    Schedule Inspection
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          </div>

          {/* Scheduled Inspections */}
          <div className="grid gap-4">
            {scheduledReports.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center text-muted-foreground">
                  No scheduled inspections. Click "Schedule Inspection" to add one.
                </CardContent>
              </Card>
            ) : (
              scheduledReports.map((report) => (
                <Card key={report.id} className="hover:shadow-md transition-shadow">
                  <CardHeader>
                    <div className="flex justify-between items-start">
                      <div>
                        <CardTitle className="text-lg">
                          {report.property.address_line1}, {report.property.city}
                        </CardTitle>
                        <CardDescription>
                          {report.type === 'check_in' ? 'Check In' : 'Check Out'} Inspection
                        </CardDescription>
                      </div>
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <CalendarIcon className="h-4 w-4" />
                        {new Date(report.scheduled_at).toLocaleDateString()} at{' '}
                        {new Date(report.scheduled_at).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <Button
                      variant="outline"
                      onClick={() => navigate(`/report/${report.id}`)}
                    >
                      View Report
                    </Button>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Schedule;
