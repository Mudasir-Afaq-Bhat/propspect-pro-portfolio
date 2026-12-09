import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useUserRole } from '@/hooks/useUserRole';
import { toast } from 'sonner';

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  propertyId?: string;
  onCreated?: () => void;
}

interface PropertyRow {
  id: string;
  address_line1: string;
  city: string;
  bedrooms: number | null;
  bathrooms: number | null;
  furnishing_status: string | null;
  notes: string | null;
}

export function RequestBookingDialog({ open, onOpenChange, propertyId, onCreated }: Props) {
  const { orgId, isAdmin } = useUserRole();
  const [props, setProps] = useState<PropertyRow[]>([]);
  const [templates, setTemplates] = useState<Array<{ id: string; name: string; type: string }>>([]);
  const [clerks, setClerks] = useState<Array<{ id: string; name: string; surname: string | null }>>([]);
  const [clerkId, setClerkId] = useState('');
  const [selProp, setSelProp] = useState(propertyId ?? '');
  const [templateId, setTemplateId] = useState('');
  const [type, setType] = useState<'check_in' | 'check_out'>('check_in');
  const [baselines, setBaselines] = useState<Array<{ id: string; report_number: number | null; finalized_at: string | null; type: string }>>([]);
  const [baselineId, setBaselineId] = useState<string>('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [bedrooms, setBedrooms] = useState('');
  const [bathrooms, setBathrooms] = useState('');
  const [furnishing, setFurnishing] = useState('unfurnished');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => { setSelProp(propertyId ?? ''); }, [propertyId]);

  useEffect(() => {
    if (!open || !orgId) return;
    supabase.from('properties')
      .select('id, address_line1, city, bedrooms, bathrooms, furnishing_status, notes')
      .eq('org_id', orgId).order('address_line1')
      .then(({ data }) => setProps((data ?? []) as PropertyRow[]));
    supabase.from('templates').select('id, name, type').eq('org_id', orgId).order('name')
      .then(({ data }) => {
        const list = data ?? [];
        setTemplates(list);
        if (!templateId && list.length) {
          const inv = list.find((t: any) => t.type === 'inventory') ?? list[0];
          setTemplateId(inv.id);
        }
      });
    if (isAdmin) {
      (async () => {
        const { data: roles } = await supabase
          .from('user_roles')
          .select('user_id, role')
          .in('role', ['clerk', 'inspector']);
        const ids = (roles ?? []).map((r: any) => r.user_id);
        if (!ids.length) { setClerks([]); return; }
        const { data: profs } = await supabase
          .from('profiles')
          .select('id, name, surname')
          .eq('org_id', orgId)
          .in('id', ids)
          .order('name');
        setClerks((profs ?? []) as any);
      })();
    }
  }, [open, orgId, isAdmin]);

  // When property selection changes, prefill the property details
  useEffect(() => {
    if (!selProp) return;
    const p = props.find(x => x.id === selProp);
    if (!p) return;
    setBedrooms(p.bedrooms != null ? String(p.bedrooms) : '');
    setBathrooms(p.bathrooms != null ? String(p.bathrooms) : '');
    setFurnishing(p.furnishing_status ?? 'unfurnished');
    setNotes(p.notes ?? '');
  }, [selProp, props]);

  // Load baseline Check-In/Inventory candidates for Check-Out reports
  useEffect(() => {
    if (!open || !selProp || !orgId || type !== 'check_out') {
      setBaselines([]);
      setBaselineId('');
      return;
    }
    (async () => {
      const { data } = await supabase
        .from('reports')
        .select('id, report_number, finalized_at, type, status, workflow_state, created_at')
        .eq('org_id', orgId)
        .eq('property_id', selProp)
        .eq('type', 'check_in')
        .is('deleted_at', null)
        .order('finalized_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false })
        .limit(10);
      const list = (data ?? []).filter((r: any) =>
        r.status === 'finalized' || r.workflow_state === 'completed'
      );
      setBaselines(list as any);
      setBaselineId(list[0]?.id ?? '');
    })();
  }, [open, selProp, orgId, type]);

  const submit = async () => {
    if (!selProp || !orgId) { toast.error('Pick a property'); return; }
    if (!templateId) { toast.error('Pick a template'); return; }
    if (isAdmin && !clerkId) { toast.error('Pick a clerk to assign'); return; }
    if (isAdmin && !date) { toast.error('Pick a scheduled date before assigning a clerk'); return; }
    setSubmitting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();

      // Update property details if changed
      const original = props.find(x => x.id === selProp);
      const newBeds = bedrooms ? parseInt(bedrooms) : null;
      const newBaths = bathrooms ? parseFloat(bathrooms) : null;
      const changed =
        (original?.bedrooms ?? null) !== newBeds ||
        (original?.bathrooms ?? null) !== newBaths ||
        (original?.furnishing_status ?? null) !== furnishing ||
        (original?.notes ?? null) !== (notes || null);
      if (changed) {
        await supabase.from('properties').update({
          bedrooms: newBeds,
          bathrooms: newBaths,
          furnishing_status: furnishing,
          notes: notes || null,
        }).eq('id', selProp);
      }

      const scheduled_at = date ? new Date(`${date}T${time || '09:00'}:00`).toISOString() : null;
      const { data: inserted, error } = await supabase.from('reports').insert({
        org_id: orgId,
        property_id: selProp,
        template_id: templateId,
        type,
        workflow_state: (isAdmin ? 'assigned' : 'requested') as any,
        status: 'draft' as any,
        scheduled_at,
        assigned_user_id: isAdmin ? clerkId : null,
        created_by: user?.id,
      } as any).select('id').single();
      if (error) throw error;

      // Clone from baseline Check-In if requested
      if (type === 'check_out' && baselineId && inserted?.id) {
        const { error: cloneErr } = await supabase.rpc('clone_report_from_baseline' as any, {
          _new_report_id: inserted.id,
          _baseline_report_id: baselineId,
        });
        if (cloneErr) {
          toast.error(`Booking created but baseline copy failed: ${cloneErr.message}`);
        } else {
          toast.success('Check-Out pre-filled from selected Check-In');
        }
      } else {
        toast.success(isAdmin ? 'Booking created and assigned' : 'Booking request submitted');
      }
      onOpenChange(false);
      onCreated?.();
    } catch (e: any) {
      toast.error(e.message ?? 'Failed to submit request');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{isAdmin ? 'Create Booking' : 'Request Booking'}</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Property</Label>
            <Select value={selProp} onValueChange={setSelProp}>
              <SelectTrigger><SelectValue placeholder="Select property" /></SelectTrigger>
              <SelectContent>
                {props.map(p => <SelectItem key={p.id} value={p.id}>{p.address_line1}, {p.city}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Template</Label>
            <Select value={templateId} onValueChange={setTemplateId}>
              <SelectTrigger><SelectValue placeholder="Select template" /></SelectTrigger>
              <SelectContent>
                {templates.map(t => <SelectItem key={t.id} value={t.id}>{t.name} ({t.type})</SelectItem>)}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">The clerk and admin can change this later if needed.</p>
          </div>

          {isAdmin && (
            <div className="space-y-2">
              <Label>Assign clerk</Label>
              <Select value={clerkId} onValueChange={setClerkId}>
                <SelectTrigger><SelectValue placeholder="Select clerk / inspector" /></SelectTrigger>
                <SelectContent>
                  {clerks.map(c => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}{c.surname ? ` ${c.surname}` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-2">
            <Label>Inspection type</Label>
            <Select value={type} onValueChange={(v: any) => setType(v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="check_in">Check-In</SelectItem>
                <SelectItem value="check_out">Check-Out</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {type === 'check_out' && (
            <div className="space-y-2">
              <Label>Baseline Check-In report</Label>
              {baselines.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No completed Check-In found for this property — this Check-Out will start from the template.
                </p>
              ) : (
                <>
                  <Select value={baselineId || 'none'} onValueChange={(v) => setBaselineId(v === 'none' ? '' : v)}>
                    <SelectTrigger><SelectValue placeholder="Select baseline" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None — start from template</SelectItem>
                      {baselines.map(b => (
                        <SelectItem key={b.id} value={b.id}>
                          {b.type === 'inventory' ? 'Inventory' : 'Check-In'} #{b.report_number ?? '—'}
                          {b.finalized_at ? ` · ${new Date(b.finalized_at).toLocaleDateString()}` : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Rooms, items, conditions, notes and photos will be copied. New photos you add later will be marked as "After" for comparison.
                  </p>
                </>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>{isAdmin ? 'Scheduled date *' : 'Preferred date'}</Label>
              <Input type="date" value={date} onChange={e => setDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Preferred time</Label>
              <Input type="time" value={time} onChange={e => setTime(e.target.value)} />
            </div>
          </div>

          <div className="border-t pt-4 space-y-3">
            <div className="text-sm font-medium">Property details</div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Bedrooms</Label>
                <Input type="number" min="0" step="1" value={bedrooms} onChange={e => setBedrooms(e.target.value)} placeholder="e.g. 2" />
              </div>
              <div className="space-y-2">
                <Label>Bathrooms</Label>
                <Input type="number" min="0" step="1" value={bathrooms} onChange={e => setBathrooms(e.target.value)} placeholder="e.g. 1" />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Furnishing</Label>
              <Select value={furnishing} onValueChange={setFurnishing}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="furnished">Furnished</SelectItem>
                  <SelectItem value="unfurnished">Unfurnished</SelectItem>
                  <SelectItem value="part_furnished">Part Furnished</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Notes for the clerk</Label>
              <Textarea value={notes} onChange={e => setNotes(e.target.value)} rows={3} placeholder="Access info, special instructions..." />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} disabled={submitting}>{isAdmin ? 'Create Booking' : 'Submit Request'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
