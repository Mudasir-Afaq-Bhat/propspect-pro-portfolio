import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { Eye, EyeOff, ArrowLeft, Building2, UserPlus } from "lucide-react";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useTranslation } from "react-i18next";
import { z } from "zod";

const invitationSchema = z.object({
  email: z.string().email().max(255),
  role: z.enum(['owner', 'manager', 'agent', 'inspector', 'clerk', 'client', 'tenant']),
  org_id: z.string().uuid(),
  expires_at: z.string(),
  used_at: z.null().optional().nullable(),
});

const emailSchema = z.string().email('Invalid email format').max(255, 'Email too long');
const passwordSchema = z.string().min(6, 'Password must be at least 6 characters');
const nameSchema = z.string().min(1, 'Name required').max(100, 'Name too long');
const orgNameSchema = z.string().min(2, 'Organisation name too short').max(120, 'Organisation name too long');

type Mode = 'login' | 'forgot-password' | 'choose' | 'create-org' | 'join-org' | 'invite-signup';

const Auth = () => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [orgName, setOrgName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [invitation, setInvitation] = useState<any>(null);
  const [showPassword, setShowPassword] = useState(false);
  const inviteToken = searchParams.get("invite");

  useEffect(() => {
    const checkExistingSession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        const { data: roleData } = await supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', session.user.id)
          .single();
        if (roleData?.role === 'tenant') navigate("/tenant");
        else if (roleData?.role === 'client') navigate("/customer");
        else if (roleData?.role) navigate("/dashboard");
        // If no role yet (orphan), keep them here so they can paste an invite or create an org.
      }
    };
    checkExistingSession();
    if (inviteToken) validateInvitation(inviteToken);
  }, []);

  const validateInvitation = async (tokenValue: string) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const { data, error } = await supabase.rpc('get_invitation_by_token', {
        _token: tokenValue,
      });

      if (error) {
        console.error('Invitation lookup error', error);
        toast.error(`Could not check invitation: ${error.message}`);
        return;
      }
      if (!data) {
        toast.error('This invitation link is invalid, already used, or expired.');
        return;
      }

      const inv = data as any;
      const validated = invitationSchema.extend({ id: z.string().uuid() }).parse(inv);
      if (!inv.org_name) { toast.error('Organisation no longer exists'); return; }
      const org = { id: inv.org_id, name: inv.org_name };

      if (session?.user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('email')
          .eq('id', session.user.id)
          .maybeSingle();
        if (profile?.email === validated.email) {
          const { data: result } = await supabase.rpc('accept_org_invitation', {
            _invitation_id: validated.id,
            _org_id: validated.org_id,
            _role: validated.role,
          });
          const r = result as { success: boolean; error?: string } | null;
          if (!r?.success) { toast.error(r?.error || 'Failed to accept invitation'); return; }
          toast.success('You have joined the organisation!');
          window.location.href = '/dashboard';
          return;
        }
        toast.error('This invitation is for a different email address');
        return;
      }

      setInvitation({ ...validated, org_name: (org as any).name });
      setEmail(validated.email);
      setMode('invite-signup');
      window.history.replaceState({}, document.title, '/auth');
    } catch (err) {
      console.error(err);
      toast.error('Failed to validate invitation');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      emailSchema.parse(email);
      passwordSchema.parse(password);
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (data.user) {
        const { data: roleData } = await supabase
          .from('user_roles').select('role').eq('user_id', data.user.id).single();
        toast.success('Welcome back!');
        if (roleData?.role === 'tenant') navigate('/tenant');
        else if (roleData?.role === 'client') navigate('/customer');
        else if (roleData?.role) navigate('/dashboard');
        else {
          // Orphan: must join an org
          setMode('join-org');
          toast.info('Your account is not part of an organisation yet. Enter your invite code or ask your admin.');
        }
      }
    } catch (error: any) {
      toast.error(error instanceof z.ZodError ? error.errors[0].message : (error.message || 'An error occurred'));
    } finally { setLoading(false); }
  };

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      nameSchema.parse(name);
      orgNameSchema.parse(orgName);
      emailSchema.parse(email);
      passwordSchema.parse(password);

      const { error } = await supabase.auth.signUp({
        email, password,
        options: {
          data: { name, org_name: orgName },
          emailRedirectTo: `${window.location.origin}/dashboard`,
        },
      });
      if (error) throw error;
      toast.success(`Welcome! ${orgName} is ready.`);
      navigate('/dashboard');
    } catch (error: any) {
      toast.error(error instanceof z.ZodError ? error.errors[0].message : (error.message || 'Signup failed'));
    } finally { setLoading(false); }
  };

  const handleInviteSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invitation) return;
    setLoading(true);
    try {
      nameSchema.parse(name);
      passwordSchema.parse(password);
      const { error } = await supabase.auth.signUp({
        email: invitation.email, password,
        options: {
          data: { name },
          emailRedirectTo: `${window.location.origin}/dashboard`,
        },
      });
      if (error) throw error;
      toast.success(`Welcome to ${invitation.org_name}!`);
      if (invitation.role === 'tenant') navigate('/tenant');
      else if (invitation.role === 'client') navigate('/customer');
      else navigate('/dashboard');
    } catch (error: any) {
      toast.error(error instanceof z.ZodError ? error.errors[0].message : (error.message || 'Signup failed'));
    } finally { setLoading(false); }
  };

  const handleApplyInviteCode = (e: React.FormEvent) => {
    e.preventDefault();
    let trimmed = inviteCode.trim();
    if (!trimmed) { toast.error('Enter an invite code'); return; }
    // If user pasted a full URL, extract the invite token from the query string
    const urlMatch = trimmed.match(/[?&]invite=([0-9a-fA-F-]{36})/);
    if (urlMatch) trimmed = urlMatch[1];
    // If still not a UUID, try last path/segment
    if (!/^[0-9a-fA-F-]{36}$/.test(trimmed)) {
      const seg = trimmed.split(/[\/?=&#\s]+/).find(s => /^[0-9a-fA-F-]{36}$/.test(s));
      if (seg) trimmed = seg;
    }
    if (!/^[0-9a-fA-F-]{36}$/.test(trimmed)) {
      toast.error('Invite code is not valid. Paste the full link or just the token.');
      return;
    }
    validateInvitation(trimmed);
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      emailSchema.parse(email);
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      toast.success('Password reset email sent. Check your inbox.');
      setMode('login');
    } catch (error: any) {
      toast.error(error instanceof z.ZodError ? error.errors[0].message : (error.message || 'Could not send password reset email'));
    } finally { setLoading(false); }
  };

  const renderHeader = (title: string, desc: string, back?: () => void) => (
    <CardHeader className="space-y-4">
      <div className="flex justify-between items-start">
        <div className="space-y-2">
          <CardTitle className="text-2xl font-bold">{title}</CardTitle>
          <CardDescription>{desc}</CardDescription>
        </div>
        <LanguageSwitcher />
      </div>
      {back && (
        <Button variant="ghost" size="sm" className="w-fit -ml-2" onClick={back} disabled={loading}>
          <ArrowLeft className="mr-1 h-4 w-4" /> Back
        </Button>
      )}
    </CardHeader>
  );

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary/10 via-background to-accent/10 p-4">
      <Card className="w-full max-w-md">
        {mode === 'login' && (
          <>
            {renderHeader(t('auth.login'), t('auth.welcomeBack'))}
            <CardContent>
              <form onSubmit={handleLogin} className="space-y-4">
                <Input type="email" placeholder={t('auth.email')} value={email}
                  onChange={(e) => setEmail(e.target.value)} required disabled={loading} />
                <div className="relative">
                  <Input type={showPassword ? 'text' : 'password'} placeholder={t('auth.password')}
                    value={password} onChange={(e) => setPassword(e.target.value)} required disabled={loading} />
                  <Button type="button" variant="ghost" size="sm"
                    className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 p-0"
                    onClick={() => setShowPassword(!showPassword)}>
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                </div>
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? t('common.loading') : t('auth.login')}
                </Button>
              </form>
              <div className="mt-4 flex flex-col items-center gap-2 text-sm">
                <button onClick={() => setMode('forgot-password')} className="text-primary hover:underline" disabled={loading}>
                  Forgot password?
                </button>
                <button onClick={() => setMode('choose')} className="text-primary hover:underline" disabled={loading}>
                  {t('auth.needAccount')}
                </button>
              </div>
              <Button variant="ghost" className="w-full mt-4" onClick={() => navigate('/')}>
                <ArrowLeft className="mr-2 h-4 w-4" />{t('auth.backToHome')}
              </Button>
            </CardContent>
          </>
        )}

        {mode === 'forgot-password' && (
          <>
            {renderHeader('Reset password', 'Enter your email and we will send you a reset link.', () => setMode('login'))}
            <CardContent>
              <form onSubmit={handleForgotPassword} className="space-y-4">
                <div className="space-y-2">
                  <Label>Email</Label>
                  <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required disabled={loading} />
                </div>
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? t('common.loading') : 'Send reset link'}
                </Button>
              </form>
            </CardContent>
          </>
        )}

        {mode === 'choose' && (
          <>
            {renderHeader('Get started', 'How would you like to join Propspect Pro?', () => setMode('login'))}
            <CardContent className="space-y-3">
              <button onClick={() => setMode('create-org')}
                className="w-full text-left p-4 rounded-lg border-2 border-border hover:border-primary hover:bg-accent/30 transition-all flex gap-3 items-start">
                <Building2 className="h-6 w-6 text-primary shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">Create a new organisation</div>
                  <div className="text-sm text-muted-foreground">You'll be the admin and can invite your team.</div>
                </div>
              </button>
              <button onClick={() => setMode('join-org')}
                className="w-full text-left p-4 rounded-lg border-2 border-border hover:border-primary hover:bg-accent/30 transition-all flex gap-3 items-start">
                <UserPlus className="h-6 w-6 text-primary shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">Join an existing organisation</div>
                  <div className="text-sm text-muted-foreground">Use the invite link or code from your admin.</div>
                </div>
              </button>
            </CardContent>
          </>
        )}

        {mode === 'create-org' && (
          <>
            {renderHeader('Create your organisation', 'You will become the admin (Owner).', () => setMode('choose'))}
            <CardContent>
              <form onSubmit={handleCreateOrg} className="space-y-4">
                <div className="space-y-2">
                  <Label>Organisation name</Label>
                  <Input value={orgName} onChange={(e) => setOrgName(e.target.value)}
                    placeholder="Acme Lettings Ltd" required disabled={loading} />
                </div>
                <div className="space-y-2">
                  <Label>Your name</Label>
                  <Input value={name} onChange={(e) => setName(e.target.value)} required disabled={loading} />
                </div>
                <div className="space-y-2">
                  <Label>Email</Label>
                  <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required disabled={loading} />
                </div>
                <div className="space-y-2 relative">
                  <Label>Password</Label>
                  <Input type={showPassword ? 'text' : 'password'} value={password}
                    onChange={(e) => setPassword(e.target.value)} required disabled={loading} />
                  <Button type="button" variant="ghost" size="sm"
                    className="absolute right-2 bottom-1 h-8 w-8 p-0"
                    onClick={() => setShowPassword(!showPassword)}>
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                </div>
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? t('common.loading') : 'Create organisation'}
                </Button>
              </form>
            </CardContent>
          </>
        )}

        {mode === 'join-org' && (
          <>
            {renderHeader('Join an organisation', 'Enter the invite code your admin sent you.', () => setMode('choose'))}
            <CardContent>
              <form onSubmit={handleApplyInviteCode} className="space-y-4">
                <div className="space-y-2">
                  <Label>Invite code or token</Label>
                  <Input value={inviteCode} onChange={(e) => setInviteCode(e.target.value)}
                    placeholder="Paste your invite code" required disabled={loading} />
                  <p className="text-xs text-muted-foreground">
                    Don't have one? Ask your organisation admin to invite your email from Team Management.
                  </p>
                </div>
                <Button type="submit" className="w-full" disabled={loading}>Continue</Button>
              </form>
            </CardContent>
          </>
        )}

        {mode === 'invite-signup' && invitation && (
          <>
            {renderHeader(`Join ${invitation.org_name}`,
              `You've been invited as ${invitation.role}. Set up your account.`,
              () => { setInvitation(null); setMode('choose'); })}
            <CardContent>
              <form onSubmit={handleInviteSignup} className="space-y-4">
                <div className="space-y-2">
                  <Label>Email</Label>
                  <Input type="email" value={invitation.email} disabled />
                </div>
                <div className="space-y-2">
                  <Label>Your name</Label>
                  <Input value={name} onChange={(e) => setName(e.target.value)} required disabled={loading} />
                </div>
                <div className="space-y-2 relative">
                  <Label>Password</Label>
                  <Input type={showPassword ? 'text' : 'password'} value={password}
                    onChange={(e) => setPassword(e.target.value)} required disabled={loading} />
                  <Button type="button" variant="ghost" size="sm"
                    className="absolute right-2 bottom-1 h-8 w-8 p-0"
                    onClick={() => setShowPassword(!showPassword)}>
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                </div>
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? t('common.loading') : 'Create account & join'}
                </Button>
              </form>
            </CardContent>
          </>
        )}
      </Card>
    </div>
  );
};

export default Auth;
