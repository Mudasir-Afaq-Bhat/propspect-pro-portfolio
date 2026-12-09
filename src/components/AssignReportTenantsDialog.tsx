import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Loader2, Plus, Trash2, UserCheck, UserPlus } from 'lucide-react';
import { toast } from 'sonner';

interface AssignReportTenantsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reportId: string;
  propertyId: string;
  onAssigned: () => void;
}

interface PropertyTenant {
  tenant_user_id: string;
  email: string;
  name: string;
}

interface Pending {
  email: string;
  name: string;
  fromProperty?: boolean;
  tenant_user_id?: string;
}

export const AssignReportTenantsDialog = ({
  open,
  onOpenChange,
  reportId,
  propertyId,
  onAssigned,
}: AssignReportTenantsDialogProps) => {
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [propertyTenants, setPropertyTenants] = useState<PropertyTenant[]>([]);
  const [selected, setSelected] = useState<Pending[]>([]);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        // Existing tenants linked to property
        const { data: tps } = await supabase
          .from('tenant_properties')
          .select('tenant_user_id')
          .eq('property_id', propertyId)
          .eq('is_current', true);

        let tenants: PropertyTenant[] = [];
        if (tps && tps.length) {
          const ids = tps.map((t) => t.tenant_user_id);
          const { data: profs } = await supabase
            .from('profiles')
            .select('id, name, surname, email')
            .in('id', ids);
          tenants = (profs || []).map((p: any) => ({
            tenant_user_id: p.id,
            email: p.email,
            name: [p.name, p.surname].filter(Boolean).join(' '),
          }));
        }

        // Already-assigned for this report
        const { data: existing } = await supabase
          .from('report_tenants')
          .select('tenant_user_id, email, name')
          .eq('report_id', reportId);

        if (cancelled) return;
        setPropertyTenants(tenants);

        // Pre-select existing assignments + linked property tenants by default
        const map = new Map<string, Pending>();
        tenants.forEach((t) =>
          map.set(t.email.toLowerCase(), {
            email: t.email,
            name: t.name,
            fromProperty: true,
            tenant_user_id: t.tenant_user_id,
          })
        );
        (existing || []).forEach((e: any) =>
          map.set(e.email.toLowerCase(), {
            email: e.email,
            name: e.name || map.get(e.email.toLowerCase())?.name || '',
            fromProperty: map.get(e.email.toLowerCase())?.fromProperty,
            tenant_user_id:
              e.tenant_user_id || map.get(e.email.toLowerCase())?.tenant_user_id,
          })
        );
        setSelected(Array.from(map.values()));
      } catch (e: any) {
        toast.error(e.message || 'Failed to load tenants');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [open, propertyId, reportId]);

  const togglePropertyTenant = (t: PropertyTenant, checked: boolean) => {
    setSelected((prev) => {
      const filtered = prev.filter(
        (p) => p.email.toLowerCase() !== t.email.toLowerCase()
      );
      if (checked) {
        filtered.push({
          email: t.email,
          name: t.name,
          fromProperty: true,
          tenant_user_id: t.tenant_user_id,
        });
      }
      return filtered;
    });
  };

  const isSelected = (email: string) =>
    selected.some((p) => p.email.toLowerCase() === email.toLowerCase());

  const addNew = () => {
    const email = newEmail.trim().toLowerCase();
    if (!email || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
      toast.error('Enter a valid email');
      return;
    }
    if (isSelected(email)) {
      toast.error('Already added');
      return;
    }
    setSelected((prev) => [...prev, { email, name: newName.trim() }]);
    setNewName('');
    setNewEmail('');
  };

  const removeAt = (email: string) => {
    setSelected((prev) =>
      prev.filter((p) => p.email.toLowerCase() !== email.toLowerCase())
    );
  };

  const handleConfirm = async () => {
    if (selected.length === 0) {
      toast.error('Select at least one tenant');
      return;
    }
    setSubmitting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();

      // Existing rows we should keep / upsert; remove ones no longer in selection
      const { data: existing } = await supabase
        .from('report_tenants')
        .select('id, email, signed_at')
        .eq('report_id', reportId);

      const keepEmails = new Set(selected.map((s) => s.email.toLowerCase()));
      const toDelete = (existing || []).filter(
        (e: any) => !keepEmails.has(e.email.toLowerCase()) && !e.signed_at
      );
      if (toDelete.length) {
        await supabase
          .from('report_tenants')
          .delete()
          .in(
            'id',
            toDelete.map((d: any) => d.id)
          );
      }

      // Upsert each selected tenant
      for (const s of selected) {
        const existingRow = (existing || []).find(
          (e: any) => e.email.toLowerCase() === s.email.toLowerCase()
        );
        if (existingRow) continue; // keep as-is

        // Check if a tenant account already exists
        const { data: prof } = await supabase
          .from('profiles')
          .select('id')
          .eq('email', s.email)
          .maybeSingle();

        let invitationId: string | null = null;
        if (!prof) {
          // Send tenant invitation
          try {
            const { data: inv, error: invErr } = await supabase.functions.invoke(
              'create-invitation',
              { body: { email: s.email, role: 'tenant' } }
            );
            if (invErr) throw invErr;
            invitationId = inv?.invitation?.id || inv?.invitationId || null;
          } catch (e: any) {
            console.error('Invitation failed for', s.email, e);
            toast.error(`Could not send invite to ${s.email}`);
          }
        }

        const { error: insErr } = await supabase.from('report_tenants').insert({
          report_id: reportId,
          email: s.email.toLowerCase(),
          name: s.name || null,
          tenant_user_id: s.tenant_user_id || prof?.id || null,
          invitation_id: invitationId,
          created_by: user?.id || null,
        });
        if (insErr) throw insErr;
      }

      // Move report to awaiting_signature
      const { error: updErr } = await supabase
        .from('reports')
        .update({ status: 'awaiting_signature', workflow_state: 'review' })
        .eq('id', reportId);
      if (updErr) throw updErr;

      toast.success('Report sent for tenant signature');
      onOpenChange(false);
      onAssigned();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || 'Failed to assign tenants');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Send for tenant signature</DialogTitle>
          <DialogDescription>
            Choose which tenants must sign this report. All selected tenants must
            sign before the report is finalized.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-5">
            {propertyTenants.length > 0 && (
              <div>
                <Label className="text-sm font-medium mb-2 block">
                  Tenants linked to this property
                </Label>
                <div className="space-y-2 border rounded-md p-3">
                  {propertyTenants.map((t) => (
                    <div
                      key={t.tenant_user_id}
                      className="flex items-center gap-3"
                    >
                      <Checkbox
                        id={`pt-${t.tenant_user_id}`}
                        checked={isSelected(t.email)}
                        onCheckedChange={(c) =>
                          togglePropertyTenant(t, c === true)
                        }
                      />
                      <label
                        htmlFor={`pt-${t.tenant_user_id}`}
                        className="flex-1 cursor-pointer text-sm"
                      >
                        <div className="font-medium">{t.name || t.email}</div>
                        <div className="text-xs text-muted-foreground">
                          {t.email}
                        </div>
                      </label>
                      <Badge variant="outline" className="text-xs">
                        <UserCheck className="h-3 w-3 mr-1" />
                        Tenant
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <Label className="text-sm font-medium mb-2 block">
                Invite a tenant by email
              </Label>
              <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
                <Input
                  placeholder="Name (optional)"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                />
                <Input
                  type="email"
                  placeholder="email@example.com"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={addNew}
                  size="icon"
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                We'll send them a link to create a tenant account and sign.
              </p>
            </div>

            {selected.length > 0 && (
              <div>
                <Label className="text-sm font-medium mb-2 block">
                  Will be assigned ({selected.length})
                </Label>
                <div className="space-y-1 border rounded-md p-2 max-h-48 overflow-auto">
                  {selected.map((s) => (
                    <div
                      key={s.email}
                      className="flex items-center justify-between gap-2 text-sm py-1"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {s.fromProperty ? (
                          <UserCheck className="h-3.5 w-3.5 text-primary shrink-0" />
                        ) : (
                          <UserPlus className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        )}
                        <span className="truncate">
                          {s.name ? `${s.name} — ` : ''}
                          {s.email}
                        </span>
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => removeAt(s.email)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button onClick={handleConfirm} disabled={submitting || loading}>
            {submitting ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : null}
            Send for signature
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
