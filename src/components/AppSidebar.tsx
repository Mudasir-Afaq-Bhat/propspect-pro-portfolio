import { Home, Building2, FileText, Calendar, BarChart3, Users, Sparkles, HelpCircle, Settings, MessageSquare } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { useUserRole } from "@/hooks/useUserRole";
import { useActiveOrg } from "@/contexts/ActiveOrgContext";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Logo } from "@/components/Logo";

type NavItem = { titleKey: string; url: string; icon: any; highlight?: boolean };

export function AppSidebar() {
  const { state } = useSidebar();
  const location = useLocation();
  const { isAdmin, isAgent, isClerk, isDeveloper } = useUserRole();
  const { orgs, activeOrgId, setActiveOrgId } = useActiveOrg();
  const { t } = useTranslation('common');
  const currentPath = location.pathname;

  const getNavCls = ({ isActive }: { isActive: boolean }) =>
    isActive ? "bg-primary/10 text-primary font-medium" : "hover:bg-muted/50";

  const renderMenuItems = (items: NavItem[]) => (
    <SidebarMenu>
      {items.map((item) => (
        <SidebarMenuItem key={item.titleKey + item.url}>
          <SidebarMenuButton asChild>
            <NavLink
              to={item.url}
              end
              className={({ isActive }) => {
                const baseClass = getNavCls({ isActive });
                return item.highlight ? `${baseClass} border-l-4 border-accent` : baseClass;
              }}
            >
              <item.icon className="mr-2 h-4 w-4" />
              <span>{t(item.titleKey)}</span>
            </NavLink>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );

  // Admin (Office) — full access
  const adminMain: NavItem[] = [
    { titleKey: "nav.dashboard", url: "/dashboard", icon: Home },
    { titleKey: "nav.properties", url: "/properties", icon: Building2 },
    { titleKey: "nav.aiUpload", url: "/ai-bulk-upload", icon: Sparkles, highlight: true },
  ];
  const adminWorkspace: NavItem[] = [
    { titleKey: "nav.reports", url: "/reports", icon: FileText },
    { titleKey: "nav.calendar", url: "/calendar", icon: Calendar },
    { titleKey: "nav.team", url: "/team", icon: Users },
    { titleKey: "messages", url: "/messages", icon: MessageSquare },
  ];
  const adminMgmt: NavItem[] = [
    { titleKey: "nav.templates", url: "/templates", icon: FileText },
    { titleKey: "nav.analytics", url: "/analytics", icon: BarChart3 },
  ];

  // Agent — booking requester only
  const agentItems: NavItem[] = [
    { titleKey: "nav.dashboard", url: "/dashboard", icon: Home },
    { titleKey: "nav.properties", url: "/properties", icon: Building2 },
    { titleKey: "nav.reports", url: "/reports", icon: FileText },
    { titleKey: "messages", url: "/messages", icon: MessageSquare },
  ];

  // Clerk — field user
  const clerkItems: NavItem[] = [
    { titleKey: "nav.dashboard", url: "/dashboard", icon: Home },
    { titleKey: "nav.mySchedule", url: "/my-schedule", icon: Calendar },
    { titleKey: "messages", url: "/messages", icon: MessageSquare },
  ];

  const helpItems: NavItem[] = [
    { titleKey: "nav.help", url: "/help", icon: HelpCircle },
    { titleKey: "nav.settings", url: "/settings", icon: Settings },
  ];

  return (
    <Sidebar collapsible="icon">
      <div className="p-4 border-b flex items-center justify-center">
        {state === 'collapsed' ? (
          <span className="text-2xl font-bold text-primary">P</span>
        ) : (
          <Logo className="h-10" />
        )}
      </div>

      <SidebarContent>
        {isDeveloper && state !== 'collapsed' && orgs.length > 0 && (
          <SidebarGroup>
            <SidebarGroupLabel>Active organisation</SidebarGroupLabel>
            <SidebarGroupContent className="px-2">
              <Select
                value={activeOrgId ?? ''}
                onValueChange={(v) => {
                  setActiveOrgId(v);
                  window.location.reload();
                }}
              >
                <SelectTrigger className="h-9 w-full text-xs">
                  <SelectValue placeholder="Select organisation" />
                </SelectTrigger>
                <SelectContent>
                  {orgs.map((o) => (
                    <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        {isAdmin && (
          <>
            <SidebarGroup>
              <SidebarGroupLabel>{t('sidebar.main')}</SidebarGroupLabel>
              <SidebarGroupContent>{renderMenuItems(adminMain)}</SidebarGroupContent>
            </SidebarGroup>
            <SidebarGroup>
              <SidebarGroupLabel>{t('sidebar.workspace')}</SidebarGroupLabel>
              <SidebarGroupContent>{renderMenuItems(adminWorkspace)}</SidebarGroupContent>
            </SidebarGroup>
            <SidebarGroup>
              <SidebarGroupLabel>{t('sidebar.management')}</SidebarGroupLabel>
              <SidebarGroupContent>{renderMenuItems(adminMgmt)}</SidebarGroupContent>
            </SidebarGroup>
          </>
        )}

        {isAgent && !isAdmin && (
          <SidebarGroup>
            <SidebarGroupLabel>Agent</SidebarGroupLabel>
            <SidebarGroupContent>{renderMenuItems(agentItems)}</SidebarGroupContent>
          </SidebarGroup>
        )}

        {isClerk && !isAdmin && (
          <SidebarGroup>
            <SidebarGroupLabel>Clerk</SidebarGroupLabel>
            <SidebarGroupContent>{renderMenuItems(clerkItems)}</SidebarGroupContent>
          </SidebarGroup>
        )}

        <SidebarGroup>
          <SidebarGroupContent>{renderMenuItems(helpItems)}</SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
