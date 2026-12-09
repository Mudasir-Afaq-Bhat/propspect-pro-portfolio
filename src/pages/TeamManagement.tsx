import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Trash2, Users, LogOut, Edit, Home } from 'lucide-react';
import { toast } from 'sonner';
import { useUserRole } from '@/hooks/useUserRole';
import { useTranslation } from 'react-i18next';
import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/AppSidebar';

import { NotificationBell } from '@/components/NotificationBell';
import { Logo } from '@/components/Logo';

interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: string;
}

const TeamManagement = () => {
  const navigate = useNavigate();
  const { hasElevatedRole, loading: roleLoading, orgId } = useUserRole();
  const { t } = useTranslation('common');
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [tenants, setTenants] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<'manager' | 'agent' | 'clerk' | 'client' | 'tenant'>('clerk');
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<TeamMember | null>(null);
  const [newRole, setNewRole] = useState<'owner' | 'manager' | 'agent' | 'clerk'>('clerk');

  // Allow all users to view, only elevated roles can edit
  const canEdit = hasElevatedRole;

  useEffect(() => {
    if (orgId) {
      loadTeamMembers();
    }
  }, [orgId]);

  const loadTeamMembers = async () => {
    try {
      if (!orgId) return;

      const { data: profiles } = await supabase
        .from('profiles')
        .select(`
          id,
          name,
          email
        `)
        .eq('org_id', orgId)
        .order('name');

      if (!profiles) return;

      // Get roles for each profile
      const membersWithRoles = await Promise.all(
        profiles.map(async (profile) => {
          const { data: roleData } = await supabase
            .from('user_roles')
            .select('role')
            .eq('user_id', profile.id)
            .single();

          return {
            ...profile,
            role: roleData?.role || 'inspector',
          };
        })
      );

      const teamOnly = membersWithRoles.filter(m => m.role !== 'tenant');
      const tenantsOnly = membersWithRoles.filter(m => m.role === 'tenant');

      setMembers(teamOnly);
      setTenants(tenantsOnly);
    } catch (error) {
      console.error('Error loading team members:', error);
      toast.error('Failed to load team members');
    } finally {
      setLoading(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        toast.error('You must be logged in');
        return;
      }

      // Call edge function to create secure invitation
      const { data, error } = await supabase.functions.invoke('create-invitation', {
        body: {
          email: inviteEmail,
          role: inviteRole,
        },
      });

      if (error) throw error;

      if (data.existingUser) {
        toast.success('Invitation sent as notification to the existing user!');
      } else {
        // Copy invitation URL to clipboard for new users
        await navigator.clipboard.writeText(data.inviteUrl);
        toast.success('Invitation link created and copied to clipboard! Share it with the new team member.');
      }
      
      setDialogOpen(false);
      setInviteEmail('');
      setInviteName('');
      setInviteRole('clerk');
    } catch (error: any) {
      console.error('Error creating invitation:', error);
      toast.error(error.message || 'Failed to create invitation');
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user?.id === memberId) {
        toast.error('You cannot remove yourself');
        return;
      }

      // Delete user role
      await supabase
        .from('user_roles')
        .delete()
        .eq('user_id', memberId);

      // Delete profile
      await supabase
        .from('profiles')
        .delete()
        .eq('id', memberId);

      toast.success('Team member removed');
      loadTeamMembers();
    } catch (error) {
      console.error('Error removing team member:', error);
      toast.error('Failed to remove team member');
    }
  };

  const handleEditRole = (member: TeamMember) => {
    setEditingMember(member);
    const r = member.role as string;
    setNewRole((r === 'inspector' ? 'clerk' : r) as 'owner' | 'manager' | 'agent' | 'clerk');
    setEditDialogOpen(true);
  };

  const handleUpdateRole = async () => {
    if (!editingMember) return;

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user?.id === editingMember.id) {
        toast.error('You cannot change your own role');
        return;
      }

      // Delete old role
      await supabase
        .from('user_roles')
        .delete()
        .eq('user_id', editingMember.id);

      // Insert new role
      await supabase
        .from('user_roles')
        .insert({
          user_id: editingMember.id,
          role: newRole
        });

      toast.success('Role updated successfully');
      setEditDialogOpen(false);
      setEditingMember(null);
      loadTeamMembers();
    } catch (error) {
      console.error('Error updating role:', error);
      toast.error('Failed to update role');
    }
  };

  if (roleLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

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
                  <span className="hidden sm:inline">{t('nav.signOut')}</span>
                </Button>
              </div>
            </div>
          </header>

          <div className="flex-1 px-3 sm:px-4 lg:container lg:mx-auto py-4 sm:py-6 lg:py-8">
            <div className="space-y-4 sm:space-y-6 lg:space-y-8">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 sm:gap-4">
                <div>
                   <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold mb-1 sm:mb-2 flex items-center gap-2">
                     <Users className="h-6 w-6 sm:h-8 sm:w-8" />
                     {t('team.title')}
                   </h1>
                   <p className="text-sm sm:text-base text-muted-foreground">
                     {canEdit ? t('team.subtitleEdit') : t('team.subtitleView')}
                   </p>
                </div>
            {canEdit && (
              <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogTrigger asChild>
                  <Button>
                    <Plus className="h-4 w-4 mr-2" />
                     {t('team.inviteMember')}
                  </Button>
                </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{t('team.inviteTitle')}</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleInvite} className="space-y-4">
                  <div>
                    <Label htmlFor="name">{t('team.name')}</Label>
                    <Input
                      id="name"
                      value={inviteName}
                      onChange={(e) => setInviteName(e.target.value)}
                      placeholder="John Doe"
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="email">{t('team.email')}</Label>
                    <Input
                      id="email"
                      type="email"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="john@example.com"
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="role">{t('team.role')}</Label>
                    <Select
                      value={inviteRole}
                      onValueChange={(value: 'manager' | 'agent' | 'clerk' | 'client' | 'tenant') => setInviteRole(value)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="manager">Admin / Office</SelectItem>
                        <SelectItem value="agent">Agent (Booking Creator)</SelectItem>
                        <SelectItem value="clerk">Clerk (Field Inspector)</SelectItem>
                        <SelectItem value="client">Customer</SelectItem>
                        <SelectItem value="tenant">Tenant</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Button type="submit" className="w-full">
                    {t('team.generateLink')}
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
            )}
          </div>

          {/* Team Members grouped by role */}
          {(() => {
            const groups: { key: string; label: string; roles: string[] }[] = [
              { key: 'admin', label: 'Admins / Office', roles: ['owner', 'manager'] },
              { key: 'agent', label: 'Agents', roles: ['agent'] },
              { key: 'clerk', label: 'Clerks (Field Inspectors)', roles: ['clerk', 'inspector'] },
              { key: 'client', label: 'Customers', roles: ['client'] },
            ];

            return groups.map((g) => {
              const groupMembers = members.filter((m) => g.roles.includes(m.role));
              return (
                <div className="space-y-4 mt-6" key={g.key}>
                  <h2 className="text-lg font-semibold flex items-center gap-2">
                    <Users className="h-5 w-5" />
                    {g.label}
                    <span className="text-sm text-muted-foreground font-normal">({groupMembers.length})</span>
                  </h2>
                  <div className="grid gap-4">
                    {groupMembers.length === 0 ? (
                      <Card>
                        <CardContent className="py-6 text-center text-muted-foreground text-sm">
                          No {g.label.toLowerCase()} yet.
                        </CardContent>
                      </Card>
                    ) : (
                      groupMembers.map((member) => (
                        <Card key={member.id}>
                          <CardHeader>
                            <div className="flex justify-between items-start">
                              <div>
                                <CardTitle className="text-lg">{member.name}</CardTitle>
                                <CardDescription>{member.email}</CardDescription>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-medium px-3 py-1 bg-primary/10 text-primary rounded-full">
                                  {member.role.charAt(0).toUpperCase() + member.role.slice(1)}
                                </span>
                                {canEdit && (
                                  <>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      onClick={() => handleEditRole(member)}
                                      title="Change role"
                                    >
                                      <Edit className="h-4 w-4" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      onClick={() => handleRemoveMember(member.id)}
                                    >
                                      <Trash2 className="h-4 w-4 text-destructive" />
                                    </Button>
                                  </>
                                )}
                              </div>
                            </div>
                          </CardHeader>
                        </Card>
                      ))
                    )}
                  </div>
                </div>
              );
            });
          })()}

          {/* Tenants Section */}
          <div className="space-y-4 mt-8">
             <h2 className="text-lg font-semibold flex items-center gap-2">
               <Home className="h-5 w-5" />
               {t('team.tenants')}
            </h2>
            <div className="grid gap-4">
              {tenants.length === 0 ? (
                <Card>
                  <CardContent className="py-8 text-center text-muted-foreground">
                    {t('team.noTenants')}
                  </CardContent>
                </Card>
              ) : (
                tenants.map((tenant) => (
                  <Card key={tenant.id}>
                    <CardHeader>
                      <div className="flex justify-between items-start">
                        <div>
                          <CardTitle className="text-lg">{tenant.name}</CardTitle>
                          <CardDescription>{tenant.email}</CardDescription>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium px-3 py-1 bg-secondary/50 text-secondary-foreground rounded-full">
                             {t('team.tenants')}
                          </span>
                          {canEdit && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleRemoveMember(tenant.id)}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          )}
                        </div>
                      </div>
                    </CardHeader>
                  </Card>
                ))
              )}
            </div>
          </div>

          <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t('team.changeRole')}</DialogTitle>
              </DialogHeader>
              {editingMember && (
                <div className="space-y-4">
                  <div>
                    <p className="text-sm text-muted-foreground">
                      {t('team.changeRoleFor')} <strong>{editingMember.name}</strong>
                    </p>
                  </div>
                  <div>
                    <Label htmlFor="new-role">{t('team.newRole')}</Label>
                    <Select
                      value={newRole}
                      onValueChange={(value: 'owner' | 'manager' | 'agent' | 'clerk') => setNewRole(value)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="owner">Owner</SelectItem>
                        <SelectItem value="manager">Admin / Office</SelectItem>
                        <SelectItem value="agent">Agent</SelectItem>
                        <SelectItem value="clerk">Clerk</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                   <Button onClick={handleUpdateRole} className="w-full">
                     {t('team.updateRole')}
                  </Button>
                </div>
              )}
            </DialogContent>
          </Dialog>
        </div>
      </div>
        </div>
      </div>
    </SidebarProvider>
  );
};

export default TeamManagement;
