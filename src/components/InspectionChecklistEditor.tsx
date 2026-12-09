import { useEffect, useMemo, useRef, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';

export type ChecklistItemType = 'yes_no' | 'number' | 'text';

export interface ChecklistItem {
  id: string;
  label: string;
  type: ChecklistItemType;
  value: string | number | null;
  notes?: string;
}

interface Props {
  reportId: string;
  checklist: any;
  setChecklist: (c: any) => void;
  readOnly?: boolean;
}

const genId = () => Math.random().toString(36).slice(2, 10);

const boolToAnswer = (v: any) => (v === true ? 'yes' : v === false ? 'no' : 'na');

/** Full default checklist, mirroring what the PDF renders. */
export const buildDefaultChecklistItems = (legacy: any = {}): ChecklistItem[] => [
  { id: genId(), label: 'Fire Alarm Working', type: 'yes_no', value: boolToAnswer(legacy.fire_alarm_working), notes: legacy.fire_alarm_notes || '' },
  { id: genId(), label: 'Carbon Monoxide Alarm', type: 'yes_no', value: boolToAnswer(legacy.carbon_monoxide_alarm) },
  { id: genId(), label: 'Smoke Detectors Count', type: 'number', value: legacy.smoke_detectors_count ?? null },
  { id: genId(), label: 'Electricity Working', type: 'yes_no', value: boolToAnswer(legacy.electricity_working) },
  { id: genId(), label: 'Water Working', type: 'yes_no', value: boolToAnswer(legacy.water_working) },
  { id: genId(), label: 'Heating Working', type: 'yes_no', value: boolToAnswer(legacy.heating_working) },
  { id: genId(), label: 'Cleaning Required', type: 'yes_no', value: boolToAnswer(legacy.cleaning_required), notes: legacy.cleaning_notes || '' },
  { id: genId(), label: 'Pets Present', type: 'yes_no', value: boolToAnswer(legacy.pets_present), notes: legacy.pet_notes || '' },
  { id: genId(), label: 'Pets Allowed', type: 'yes_no', value: boolToAnswer(legacy.pets_allowed) },
  { id: genId(), label: 'Smoking Allowed', type: 'yes_no', value: boolToAnswer(legacy.smoking_allowed) },
  { id: genId(), label: 'Odour Present', type: 'yes_no', value: boolToAnswer(legacy.odor_present), notes: legacy.odor_description || '' },
  { id: genId(), label: 'Keys Handed Over', type: 'number', value: legacy.keys_count ?? null },
];

export const InspectionChecklistEditor = ({ reportId, checklist, setChecklist, readOnly = false }: Props) => {
  const [saving, setSaving] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newType, setNewType] = useState<ChecklistItemType>('yes_no');
  const seededRef = useRef(false);

  const items: ChecklistItem[] = useMemo(() => {
    const raw = checklist?.custom_items;
    return Array.isArray(raw) ? (raw as ChecklistItem[]) : [];
  }, [checklist]);

  // Seed the full default list once, so nothing that appears in the PDF is missing here.
  useEffect(() => {
    if (readOnly || seededRef.current) return;
    if (!checklist?.id) return;
    if (items.length > 0) {
      seededRef.current = true;
      return;
    }

    seededRef.current = true;
    persist(buildDefaultChecklistItems(checklist));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checklist, items.length, readOnly]);

  const persist = async (next: ChecklistItem[]) => {
    setChecklist({ ...(checklist || { report_id: reportId }), custom_items: next });
    setSaving(true);
    try {
      if (checklist?.id) {
        const { error } = await supabase
          .from('report_checklists')
          .update({ custom_items: next as any })
          .eq('id', checklist.id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from('report_checklists')
          .insert({ report_id: reportId, custom_items: next as any })
          .select()
          .single();
        if (error) throw error;
        setChecklist(data);
      }
    } catch (e: any) {
      toast.error(e.message || 'Failed to save checklist');
    } finally {
      setSaving(false);
    }
  };

  const updateItem = (id: string, patch: Partial<ChecklistItem>) =>
    persist(items.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  const removeItem = (id: string) => persist(items.filter((i) => i.id !== id));

  const addItem = () => {
    const label = newLabel.trim();
    if (!label) {
      toast.error('Enter a checklist item name');
      return;
    }
    persist([...items, { id: genId(), label, type: newType, value: newType === 'yes_no' ? 'na' : null }]);
    setNewLabel('');
    setNewType('yes_no');
  };

  const startFresh = () => persist(buildDefaultChecklistItems(checklist || {}));

  return (
    <Card className="mb-6">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle>Inspection Checklist</CardTitle>
          {saving && <span className="text-xs text-muted-foreground">Saving…</span>}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {items.length === 0 && (
          <div className="text-sm text-muted-foreground flex items-center justify-between gap-3">
            <span>No checklist items yet.</span>
            {!readOnly && (
              <Button size="sm" variant="outline" onClick={startFresh}>
                Load standard checklist
              </Button>
            )}
          </div>
        )}

        {items.map((item) => (
          <div key={item.id} className="rounded-md border p-3 space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <Input
                className="flex-1"
                value={item.label}
                disabled={readOnly}
                onChange={(e) =>
                  setChecklist({
                    ...checklist,
                    custom_items: items.map((i) => (i.id === item.id ? { ...i, label: e.target.value } : i)),
                  })
                }
                onBlur={(e) => {
                  if (!readOnly && e.target.value !== undefined) updateItem(item.id, { label: e.target.value });
                }}
              />
              <div className="flex items-center gap-2">
                {item.type === 'yes_no' ? (
                  <Select
                    value={(item.value as string) || 'na'}
                    disabled={readOnly}
                    onValueChange={(v) => updateItem(item.id, { value: v })}
                  >
                    <SelectTrigger className="w-28">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="yes">Yes</SelectItem>
                      <SelectItem value="no">No</SelectItem>
                      <SelectItem value="na">N/A</SelectItem>
                    </SelectContent>
                  </Select>
                ) : item.type === 'number' ? (
                  <Input
                    type="number"
                    min={0}
                    step={1}
                    inputMode="numeric"
                    className="w-28"
                    placeholder="0"
                    disabled={readOnly}
                    value={item.value === null || item.value === undefined ? '' : String(item.value)}
                    onChange={(e) =>
                      setChecklist({
                        ...checklist,
                        custom_items: items.map((i) =>
                          i.id === item.id ? { ...i, value: e.target.value === '' ? null : Number(e.target.value) } : i
                        ),
                      })
                    }
                    onBlur={(e) =>
                      !readOnly &&
                      updateItem(item.id, { value: e.target.value === '' ? null : Number(e.target.value) })
                    }
                  />
                ) : (
                  <Input
                    className="w-44"
                    placeholder="Answer"
                    disabled={readOnly}
                    value={(item.value as string) || ''}
                    onChange={(e) =>
                      setChecklist({
                        ...checklist,
                        custom_items: items.map((i) => (i.id === item.id ? { ...i, value: e.target.value } : i)),
                      })
                    }
                    onBlur={(e) => !readOnly && updateItem(item.id, { value: e.target.value })}
                  />
                )}
                {!readOnly && (
                  <Button variant="ghost" size="sm" onClick={() => removeItem(item.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
            <Textarea
              rows={1}
              placeholder="Notes (optional)"
              disabled={readOnly}
              value={item.notes || ''}
              onChange={(e) =>
                setChecklist({
                  ...checklist,
                  custom_items: items.map((i) => (i.id === item.id ? { ...i, notes: e.target.value } : i)),
                })
              }
              onBlur={(e) => !readOnly && updateItem(item.id, { notes: e.target.value })}
            />
          </div>
        ))}

        {!readOnly && (
          <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t">
            <div className="flex-1">
              <Label className="text-xs text-muted-foreground">New item</Label>
              <Input
                value={newLabel}
                placeholder="e.g. Boiler serviced"
                onChange={(e) => setNewLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addItem();
                  }
                }}
              />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Answer type</Label>
              <Select value={newType} onValueChange={(v) => setNewType(v as ChecklistItemType)}>
                <SelectTrigger className="w-full sm:w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="yes_no">Yes / No / N/A</SelectItem>
                  <SelectItem value="number">Number</SelectItem>
                  <SelectItem value="text">Text</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button className="gap-2 self-end" onClick={addItem}>
              <Plus className="h-4 w-4" />
              Add
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
