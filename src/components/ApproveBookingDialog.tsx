import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useUserRole } from '@/hooks/useUserRole';
import { toast } from 'sonner';

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  reportId: string;
  defaultScheduledAt?: string | null;
  onApproved?: () => void;
}

export function ApproveBookingDialog({ open, onOpenChange, reportId, defaultScheduledAt, onApproved }: Props) {
  const { orgId } = useUserRole();
  const [clerks, setClerks] = useState<Array<{ id: string; name: string }>>([]);
  const [templates, setTemplates] = useState<Array<{ id: string; name: string; type: string }>>([]);
  const [clerkId, setClerkId] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [propertyInfo, setPropertyInfo] = useState<{ bedrooms: number | null; bathrooms: number | null; furnishing_status: string | null; notes: string | null } | null>(null);

  useEffect(() => {
    if (defaultScheduledAt) {
      const d = new Date(defaultScheduledAt);
      setDate(d.toISOString().slice(0, 10));
      setTime(d.toTimeString().slice(0, 5));
    }
  }, [defaultScheduledAt]);

  useEffect(() => {
    if (!open || !orgId || !reportId) return;
    (async () => {
      const { data: profs } = await supabase.from('profiles').select('id, name').eq('org_id', orgId);
      const ids = (profs ?? []).map(p => p.id);
      if (ids.length) {
        const { data: roles } = await supabase.from('user_roles').select('user_id, role').in('user_id', ids);
        const fieldIds = new Set((roles ?? []).filter(r => r.role === 'clerk' || r.role === 'inspector').map(r => r.user_id));
        setClerks((profs ?? []).filter(p => fieldIds.has(p.id)).map(p => ({ id: p.id, name: p.name })));
      }

      const { data: tpls } = await supabase.from('templates').select('id, name, type').eq('org_id', orgId).order('name');
      setTemplates(tpls ?? []);

      const { data: rep } = await supabase.from('reports').select('template_id, property_id').eq('id', reportId).maybeSingle();
      if (rep?.template_id) setTemplateId(rep.template_id);
      if (rep?.property_id) {
        const { data: prop } = await supabase.from('properties')
          .select('bedrooms, bathrooms, furnishing_status, notes')
          .eq('id', rep.property_id).maybeSingle();
        setPropertyInfo(prop as any);
      }
    })();
  }, [open, orgId, reportId]);

  const approve = async () => {
    if (!clerkId || !date) { toast.error('Pick a clerk and date'); return; }
    setSubmitting(true);
    try {
      const scheduled_at = new Date(`${date}T${time || '09:00'}:00`).toISOString();
      const { error } = await supabase.from('reports').update({
        assigned_user_id: clerkId,
        scheduled_at,
        workflow_state: 'assigned' as any,
        ...(templateId ? { template_id: templateId } : {}),
      }).eq('id', reportId);
      if (error) throw error;
      // Rooms + items are seeded automatically by a DB trigger when template_id changes (and report has none yet).

      toast.success('Booking approved & assigned');
      onOpenChange(false);
      onApproved?.();
    } catch (e: any) {
      toast.error(e.message ?? 'Failed to approve');
    } finally {
      setSubmitting(false);
    }
  };

  const decline = async () => {
    if (!confirm('Decline this booking request?')) return;
    setSubmitting(true);
    try {
      const { error } = await supabase.from('reports').update({ workflow_state: 'cancelled' as any }).eq('id', reportId);
      if (error) throw error;
      toast.success('Request declined');
      onOpenChange(false);
      onApproved?.();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Approve & Assign Booking</DialogTitle></DialogHeader>
        <div className="space-y-4">
          {propertyInfo && (
            <div className="rounded-md border bg-muted/40 p-3 text-sm">
              <div className="font-medium mb-1">Agent's property details</div>
              <div className="text-muted-foreground">
                {propertyInfo.bedrooms ?? '—'} bed · {propertyInfo.bathrooms ?? '—'} bath · {propertyInfo.furnishing_status ?? 'unspecified'}
              </div>
              {propertyInfo.notes && <div className="mt-2 whitespace-pre-wrap">{propertyInfo.notes}</div>}
            </div>
          )}
          <div className="space-y-2">
            <Label>Template</Label>
            <Select value={templateId} onValueChange={setTemplateId}>
              <SelectTrigger><SelectValue placeholder="Select template" /></SelectTrigger>
              <SelectContent>
                {templates.map(t => <SelectItem key={t.id} value={t.id}>{t.name} ({t.type})</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Assign clerk</Label>
            <Select value={clerkId} onValueChange={setClerkId}>
              <SelectTrigger><SelectValue placeholder="Select clerk / inspector" /></SelectTrigger>
              <SelectContent>
                {clerks.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Date</Label>
              <Input type="date" value={date} onChange={e => setDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Time</Label>
              <Input type="time" value={time} onChange={e => setTime(e.target.value)} />
            </div>
          </div>
        </div>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="destructive" onClick={decline} disabled={submitting}>Decline</Button>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={approve} disabled={submitting}>Approve & Assign</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
