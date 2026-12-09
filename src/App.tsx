import React from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { StaffRoute, TenantRoute, ElevatedRoute, AdminRoute, AgentRoute, ClerkRoute, CustomerRoute } from "@/components/ProtectedRoute";
import CustomerPortal from "./pages/CustomerPortal";
import Landing from "./pages/Landing";
import Auth from "./pages/Auth";
import ResetPassword from "./pages/ResetPassword";
import Dashboard from "./pages/Dashboard";
import Properties from "./pages/Properties";
import PropertyDetail from "./pages/PropertyDetail";
import Templates from "./pages/Templates";
import ReportDetail from "./pages/ReportDetail";
import ReportPhotoCompare from "./pages/ReportPhotoCompare";
import Reports from "./pages/Reports";
import Analytics from "./pages/Analytics";
import Schedule from "./pages/Schedule";
import CalendarSchedule from "./pages/CalendarSchedule";
import MySchedule from "./pages/MySchedule";
import TeamManagement from "./pages/TeamManagement";
import Messages from "./pages/Messages";
import Settings from "./pages/Settings";
import NotFound from "./pages/NotFound";
import AIBulkUpload from "./pages/AIBulkUpload";
import Help from "./pages/Help";
import TenantPortal from "./pages/TenantPortal";
import TenantReportView from "./pages/TenantReportView";
import { ActiveOrgProvider } from "@/contexts/ActiveOrgContext";
import "./i18n/config";

// Create QueryClient outside component to prevent re-creation on every render
const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <ActiveOrgProvider>
          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<Landing />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            
            {/* Staff Routes - Not accessible by tenants */}
            <Route path="/dashboard" element={<StaffRoute><Dashboard /></StaffRoute>} />
            <Route path="/properties" element={<StaffRoute><Properties /></StaffRoute>} />
            <Route path="/properties/:id" element={<StaffRoute><PropertyDetail /></StaffRoute>} />
            <Route path="/properties/:propertyId/reports/:reportId" element={<StaffRoute><ReportDetail /></StaffRoute>} />
            <Route path="/reports" element={<StaffRoute><Reports /></StaffRoute>} />
            <Route path="/reports/:reportId" element={<StaffRoute><ReportDetail /></StaffRoute>} />
            <Route path="/reports/:reportId/compare" element={<StaffRoute><ReportPhotoCompare /></StaffRoute>} />
            <Route path="/report/:reportId" element={<StaffRoute><ReportDetail /></StaffRoute>} />
            <Route path="/calendar" element={<StaffRoute><CalendarSchedule /></StaffRoute>} />
            <Route path="/my-schedule" element={<StaffRoute><MySchedule /></StaffRoute>} />
            <Route path="/team" element={<StaffRoute><TeamManagement /></StaffRoute>} />
            <Route path="/messages" element={<StaffRoute><Messages /></StaffRoute>} />
            <Route path="/settings" element={<StaffRoute><Settings /></StaffRoute>} />
            <Route path="/ai-bulk-upload" element={<AdminRoute><AIBulkUpload /></AdminRoute>} />
            <Route path="/help" element={<StaffRoute><Help /></StaffRoute>} />
            
            {/* Admin (Office) only */}
            <Route path="/templates" element={<AdminRoute><Templates /></AdminRoute>} />
            <Route path="/analytics" element={<AdminRoute><Analytics /></AdminRoute>} />
            <Route path="/schedule" element={<AdminRoute><Schedule /></AdminRoute>} />
            
            {/* Tenant Portal */}
            <Route path="/tenant" element={<TenantRoute><TenantPortal /></TenantRoute>} />
            <Route path="/tenant/report/:reportId" element={<TenantRoute><TenantReportView /></TenantRoute>} />

            {/* Customer Portal */}
            <Route path="/customer" element={<CustomerRoute><CustomerPortal /></CustomerRoute>} />
            
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
          </ActiveOrgProvider>
        </BrowserRouter>
      </TooltipProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;