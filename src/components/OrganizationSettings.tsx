import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { useUserRole } from '@/hooks/useUserRole';
import { Loader2, Copy, RefreshCw } from 'lucide-react';

type MessagingPolicy = 'everyone' | 'admins_only' | 'to_admins_only' | 'disabled';

export const OrganizationSettings = () => {
  const { orgId, hasElevatedRole, isDeveloper, role } = useUserRole();
  const canEditDetails = hasElevatedRole && !isDeveloper; // developer doesn't belong to an org
  const canEditWebhooks = isDeveloper;

  // Org details
  const [orgName, setOrgName] = useState('');
  const [localeDefault, setLocaleDefault] = useState('en');
  const [messagingPolicy, setMessagingPolicy] = useState<MessagingPolicy>('everyone');

  // Webhooks (developer only)
  const [allOrgs, setAllOrgs] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string>('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [technicalWebhookUrl, setTechnicalWebhookUrl] = useState('');
  const [technicalWebhookSecret, setTechnicalWebhookSecret] = useState('');

  const [loading, setLoading] = useState(true);
  const [savingDetails, setSavingDetails] = useState(false);
  const [savingHooks, setSavingHooks] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generatingTechnical, setGeneratingTechnical] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        if (orgId) {
          const { data: org } = await supabase
            .from('organizations')
            .select('name, locale_default, messaging_policy')
            .eq('id', orgId)
            .maybeSingle();
          if (org) {
            setOrgName(org.name || '');
            setLocaleDefault(org.locale_default || 'en');
            setMessagingPolicy(((org as any).messaging_policy as MessagingPolicy) || 'everyone');
          }
        }

        if (canEditWebhooks) {
          const { data: orgs } = await supabase
            .from('organizations')
            .select('id, name')
            .order('name');
          if (orgs && orgs.length) {
            setAllOrgs(orgs);
            setSelectedOrgId(orgs[0].id);
          }
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [orgId, canEditWebhooks]);

  // Load webhook config when developer changes selected org
  useEffect(() => {
    if (!canEditWebhooks || !selectedOrgId) return;
    (async () => {
      const { data } = await supabase
        .from('organizations')
        .select('n8n_webhook_url, n8n_webhook_secret, n8n_technical_webhook_url, n8n_technical_webhook_secret')
        .eq('id', selectedOrgId)
        .maybeSingle();
      setWebhookUrl((data as any)?.n8n_webhook_url || '');
      setWebhookSecret((data as any)?.n8n_webhook_secret || '');
      setTechnicalWebhookUrl((data as any)?.n8n_technical_webhook_url || '');
      setTechnicalWebhookSecret((data as any)?.n8n_technical_webhook_secret || '');
    })();
  }, [selectedOrgId, canEditWebhooks]);

  const generateSecret = (type: 'standard' | 'technical' = 'standard') => {
    const setGen = type === 'standard' ? setGenerating : setGeneratingTechnical;
    const setSec = type === 'standard' ? setWebhookSecret : setTechnicalWebhookSecret;
    setGen(true);
    const arr = new Uint8Array(32);
    crypto.getRandomValues(arr);
    setSec(Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join(''));
    setGen(false);
  };

  const copyToClipboard = async (text: string, label: string) => {
    try { await navigator.clipboard.writeText(text); toast.success(`${label} copied`); }
    catch { toast.error('Failed to copy'); }
  };

  const saveDetails = async () => {
    if (!orgId) return;
    setSavingDetails(true);
    try {
      const { error } = await supabase
        .from('organizations')
        .update({
          name: orgName,
          locale_default: localeDefault,
          messaging_policy: messagingPolicy,
        })
        .eq('id', orgId);
      if (error) throw error;
      toast.success('Organisation details saved');
    } catch (e: any) {
      toast.error(e.message || 'Failed to save');
    } finally {
      setSavingDetails(false);
    }
  };

  const saveHooks = async () => {
    if (!selectedOrgId) return;
    setSavingHooks(true);
    try {
      const { error } = await supabase
        .from('organizations')
        .update({
          n8n_webhook_url: webhookUrl || null,
          n8n_webhook_secret: webhookSecret || null,
          n8n_technical_webhook_url: technicalWebhookUrl || null,
          n8n_technical_webhook_secret: technicalWebhookSecret || null,
        })
        .eq('id', selectedOrgId);
      if (error) throw error;
      toast.success('Webhook configuration saved');
    } catch (e: any) {
      toast.error(e.message || 'Failed to save webhook configuration');
    } finally {
      setSavingHooks(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-6">
          <Loader2 className="h-6 w-6 animate-spin" />
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      {/* Organisation details — visible to org members (not developer) */}
      {orgId && (
        <Card>
          <CardHeader>
            <CardTitle>Organisation Details</CardTitle>
            <CardDescription>
              {canEditDetails
                ? 'Update your organisation information and messaging permissions.'
                : 'Information about your organisation. Only administrators can make changes.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Organisation name</Label>
              <Input value={orgName} onChange={(e) => setOrgName(e.target.value)} disabled={!canEditDetails} />
            </div>
            <div className="space-y-2">
              <Label>Default language</Label>
              <Input
                value={localeDefault}
                onChange={(e) => setLocaleDefault(e.target.value)}
                disabled={!canEditDetails}
                maxLength={2}
              />
            </div>
            <div className="space-y-2">
              <Label>Your role</Label>
              <Input value={role ? role.charAt(0).toUpperCase() + role.slice(1) : '—'} disabled />
            </div>

            <div className="space-y-2 pt-2 border-t">
              <Label>Messaging policy</Label>
              <Select
                value={messagingPolicy}
                onValueChange={(v: MessagingPolicy) => setMessagingPolicy(v)}
                disabled={!canEditDetails}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="everyone">Everyone can message anyone</SelectItem>
                  <SelectItem value="to_admins_only">Members can only message admins</SelectItem>
                  <SelectItem value="admins_only">Only admins can message each other</SelectItem>
                  <SelectItem value="disabled">Disable messaging</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Controls who can send direct messages inside your organisation.
              </p>
            </div>

            {canEditDetails && (
              <Button onClick={saveDetails} disabled={savingDetails}>
                {savingDetails && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save details
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {/* Automation Integration — developer only */}
      {canEditWebhooks && (
        <Card>
          <CardHeader>
            <CardTitle>Automation Integration</CardTitle>
            <CardDescription>
              Developer-only. Configure n8n automation webhooks per organisation.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <Label>Organisation</Label>
              <Select value={selectedOrgId} onValueChange={setSelectedOrgId}>
                <SelectTrigger><SelectValue placeholder="Select organisation" /></SelectTrigger>
                <SelectContent>
                  {allOrgs.map((o) => (
                    <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-4 p-4 border rounded-lg">
              <h3 className="font-semibold text-base">Standard Inventory Reports</h3>
              <p className="text-xs text-muted-foreground">Used for Check-In and Check-Out inspection reports</p>
              <div className="space-y-2">
                <Label>Webhook URL</Label>
                <div className="flex gap-2">
                  <Input type="url" value={webhookUrl} onChange={(e) => setWebhookUrl(e.target.value)} className="flex-1" />
                  <Button variant="outline" size="icon" onClick={() => copyToClipboard(webhookUrl, 'Webhook URL')} disabled={!webhookUrl}>
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Webhook Secret</Label>
                <div className="flex gap-2">
                  <Input type="password" value={webhookSecret} onChange={(e) => setWebhookSecret(e.target.value)} className="flex-1" />
                  <Button variant="outline" size="icon" onClick={() => copyToClipboard(webhookSecret, 'Webhook secret')} disabled={!webhookSecret}>
                    <Copy className="h-4 w-4" />
                  </Button>
                  <Button variant="outline" size="icon" onClick={() => generateSecret('standard')} disabled={generating}>
                    <RefreshCw className={`h-4 w-4 ${generating ? 'animate-spin' : ''}`} />
                  </Button>
                </div>
              </div>
            </div>

            <div className="space-y-4 p-4 border rounded-lg">
              <h3 className="font-semibold text-base">Technical Machinery Reports</h3>
              <p className="text-xs text-muted-foreground">Separate workflow for technical machinery reports</p>
              <div className="space-y-2">
                <Label>Webhook URL</Label>
                <div className="flex gap-2">
                  <Input type="url" value={technicalWebhookUrl} onChange={(e) => setTechnicalWebhookUrl(e.target.value)} className="flex-1" />
                  <Button variant="outline" size="icon" onClick={() => copyToClipboard(technicalWebhookUrl, 'Technical Webhook URL')} disabled={!technicalWebhookUrl}>
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Webhook Secret</Label>
                <div className="flex gap-2">
                  <Input type="password" value={technicalWebhookSecret} onChange={(e) => setTechnicalWebhookSecret(e.target.value)} className="flex-1" />
                  <Button variant="outline" size="icon" onClick={() => copyToClipboard(technicalWebhookSecret, 'Technical webhook secret')} disabled={!technicalWebhookSecret}>
                    <Copy className="h-4 w-4" />
                  </Button>
                  <Button variant="outline" size="icon" onClick={() => generateSecret('technical')} disabled={generatingTechnical}>
                    <RefreshCw className={`h-4 w-4 ${generatingTechnical ? 'animate-spin' : ''}`} />
                  </Button>
                </div>
              </div>
            </div>

            <Button onClick={saveHooks} disabled={savingHooks || !selectedOrgId}>
              {savingHooks && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save webhook configuration
            </Button>
          </CardContent>
        </Card>
      )}
    </>
  );
};
