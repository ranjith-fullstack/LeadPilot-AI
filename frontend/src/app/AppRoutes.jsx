import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { AnalyticsPage } from '../features/analytics/AnalyticsPage'
import { AiClassificationPage } from '../features/aiClassification/AiClassificationPage'
import { AssistantPage } from '../features/assistant/AssistantPage'
import { AutomationsPage } from '../features/automations/AutomationsPage'
import { CampaignsPage } from '../features/campaigns/CampaignsPage'
import { DashboardPage } from '../features/dashboard/DashboardPage'
import { DiscoveryPage } from '../features/discovery/DiscoveryPage'
import { DiscoveryJobPage } from '../features/discovery/DiscoveryJobPage'
import { DiscoveryJobsPage } from '../features/discovery/DiscoveryJobsPage'
import { EmailStudioPage } from '../features/email/EmailStudioPage'
import { EmailDeliveryPage } from '../features/emailDelivery/EmailDeliveryPage'
import { FollowUpsPage } from '../features/followups/FollowUpsPage'
import { InboxPage } from '../features/inbox/InboxPage'
import { EnrichmentPage } from '../features/enrichment/EnrichmentPage'
import { LeadsPage } from '../features/leads/LeadsPage'
import { LeadCreatePage } from '../features/leads/LeadCreatePage'
import { LeadDetailsPage } from '../features/leads/LeadDetailsPage'
import { LeadEditPage } from '../features/leads/LeadEditPage'
import { OrganizationsPage } from '../features/organizations/OrganizationsPage'
import { CreateOrganizationPage } from '../features/organizations/CreateOrganizationPage'
import { OrgSettingsPage } from '../features/organizations/OrgSettingsPage'
import { MembersPage } from '../features/organizations/MembersPage'
import { InvitationsPage } from '../features/organizations/InvitationsPage'
import { PipelinePage } from '../features/pipeline/PipelinePage'
import { ScoringPage } from '../features/scoring/ScoringPage'
import { SettingsPage } from '../features/settings/SettingsPage'
import { VerificationPage } from '../features/verification/VerificationPage'
import { WorkflowsPage } from '../features/workflows/WorkflowsPage'
import { ProposalsPage } from '../features/proposals/ProposalsPage'
import { ProposalPublicPage } from '../features/proposals/ProposalPublicPage'
import { InvoicesPage } from '../features/invoices/InvoicesPage'
import { BillingPage } from '../features/billing/BillingPage'
import { PricingPage } from '../features/billing/PricingPage'
import { PortalAuthProvider } from '../features/portal/PortalAuthContext'
import { PortalLayout } from '../features/portal/PortalLayout'
import { PortalProtectedRoute } from '../features/portal/PortalProtectedRoute'
import { PortalLoginPage } from '../features/portal/pages/PortalLoginPage'
import { PortalActivatePage } from '../features/portal/pages/PortalActivatePage'
import { PortalForgotPasswordPage } from '../features/portal/pages/PortalForgotPasswordPage'
import { PortalResetPasswordPage } from '../features/portal/pages/PortalResetPasswordPage'
import { PortalDashboardPage } from '../features/portal/pages/PortalDashboardPage'
import { PortalProposalsPage } from '../features/portal/pages/PortalProposalsPage'
import { PortalInvoicesPage } from '../features/portal/pages/PortalInvoicesPage'
import { PortalProjectsPage } from '../features/portal/pages/PortalProjectsPage'
import { PortalMessagesPage } from '../features/portal/pages/PortalMessagesPage'
import { PortalProfilePage } from '../features/portal/pages/PortalProfilePage'
import { AdminRoute } from '../features/admin/AdminRoute'
import { AdminLayout } from '../features/admin/AdminLayout'
import { AdminDashboardPage } from '../features/admin/pages/AdminDashboardPage'
import { AdminOrganizationsPage } from '../features/admin/pages/AdminOrganizationsPage'
import { AdminOrganizationDetailPage } from '../features/admin/pages/AdminOrganizationDetailPage'
import { AdminUsersPage } from '../features/admin/pages/AdminUsersPage'
import { AdminSubscriptionsPage } from '../features/admin/pages/AdminSubscriptionsPage'
import { AdminPlansPage } from '../features/admin/pages/AdminPlansPage'
import { AdminUsagePage } from '../features/admin/pages/AdminUsagePage'
import { AdminAuditLogsPage } from '../features/admin/pages/AdminAuditLogsPage'
import { AdminSystemHealthPage } from '../features/admin/pages/AdminSystemHealthPage'
import { SettingsOrganizationPage } from '../features/admin/pages/SettingsOrganizationPage'
import { SettingsTeamPage } from '../features/admin/pages/SettingsTeamPage'
import { SettingsPermissionsPage } from '../features/admin/pages/SettingsPermissionsPage'
import { ProtectedLayout } from './ProtectedLayout'
import { NotFoundPage } from './NotFoundPage'
import { ProtectedRoute, PublicOnlyRoute } from '../components/auth/ProtectedRoute'
import { LoginPage } from '../features/auth/LoginPage'
import { RegisterPage } from '../features/auth/RegisterPage'
import { ForgotPasswordPage } from '../features/auth/ForgotPasswordPage'
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage'
import { VerifyEmailPage } from '../features/auth/VerifyEmailPage'
import { VerifyEmailPendingPage } from '../features/auth/VerifyEmailPendingPage'

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/proposal/:token" element={<ProposalPublicPage />} />
      <Route path="/pricing" element={<PricingPage />} />

      <Route path="/portal" element={<PortalAuthProvider><Outlet /></PortalAuthProvider>}>
        <Route path="login" element={<PortalLoginPage />} />
        <Route path="activate" element={<PortalActivatePage />} />
        <Route path="forgot-password" element={<PortalForgotPasswordPage />} />
        <Route path="reset-password" element={<PortalResetPasswordPage />} />
        <Route element={<PortalProtectedRoute />}>
          <Route element={<PortalLayout />}>
            <Route index element={<Navigate to="/portal/dashboard" replace />} />
            <Route path="dashboard" element={<PortalDashboardPage />} />
            <Route path="proposals" element={<PortalProposalsPage />} />
            <Route path="invoices" element={<PortalInvoicesPage />} />
            <Route path="projects" element={<PortalProjectsPage />} />
            <Route path="messages" element={<PortalMessagesPage />} />
            <Route path="profile" element={<PortalProfilePage />} />
          </Route>
        </Route>
        <Route index element={<Navigate to="/portal/dashboard" replace />} />
      </Route>

      <Route element={<PublicOnlyRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/verify-email/pending" element={<VerifyEmailPendingPage />} />
      </Route>

      <Route element={<AdminRoute />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboardPage />} />
          <Route path="organizations" element={<AdminOrganizationsPage />} />
          <Route path="organizations/:id" element={<AdminOrganizationDetailPage />} />
          <Route path="users" element={<AdminUsersPage />} />
          <Route path="subscriptions" element={<AdminSubscriptionsPage />} />
          <Route path="plans" element={<AdminPlansPage />} />
          <Route path="usage" element={<AdminUsagePage />} />
          <Route path="audit-logs" element={<AdminAuditLogsPage />} />
          <Route path="system-health" element={<AdminSystemHealthPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<ProtectedLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="organizations" element={<OrganizationsPage />} />
          <Route path="organizations/create" element={<CreateOrganizationPage />} />
          <Route path="organizations/:organizationId/settings" element={<OrgSettingsPage />} />
          <Route path="organizations/:organizationId/members" element={<MembersPage />} />
          <Route path="organizations/:organizationId/invitations" element={<InvitationsPage />} />
          <Route path="leads" element={<LeadsPage />} />
          <Route path="leads/new" element={<LeadCreatePage />} />
          <Route path="leads/:id" element={<LeadDetailsPage />} />
          <Route path="leads/:id/edit" element={<LeadEditPage />} />
          <Route path="discovery" element={<DiscoveryPage />} />
          <Route path="discovery/jobs" element={<DiscoveryJobsPage />} />
          <Route path="discovery/jobs/:jobId" element={<DiscoveryJobPage />} />
          <Route path="enrichment" element={<EnrichmentPage />} />
          <Route path="verification" element={<VerificationPage />} />
          <Route path="workflows" element={<WorkflowsPage />} />
          <Route path="scoring" element={<ScoringPage />} />
          <Route path="pipeline" element={<PipelinePage />} />
          <Route path="proposals" element={<ProposalsPage />} />
          <Route path="proposals/:id" element={<ProposalsPage />} />
          <Route path="invoices" element={<InvoicesPage />} />
          <Route path="invoices/:id" element={<InvoicesPage />} />
          <Route path="billing" element={<BillingPage />} />
          <Route path="billing/plans" element={<PricingPage embedded />} />
          <Route path="campaigns" element={<CampaignsPage />} />
          <Route path="email-studio" element={<EmailStudioPage />} />
          <Route path="email-delivery" element={<EmailDeliveryPage />} />
          <Route path="follow-ups" element={<FollowUpsPage />} />
          <Route path="inbox" element={<InboxPage />} />
          <Route path="automations" element={<AutomationsPage />} />
          <Route path="assistant" element={<AssistantPage />} />
          <Route path="analytics" element={<AnalyticsPage />} />
          <Route path="ai-classification" element={<AiClassificationPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="settings/organization" element={<SettingsOrganizationPage />} />
          <Route path="settings/team" element={<SettingsTeamPage />} />
          <Route path="settings/permissions" element={<SettingsPermissionsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  )
}

export default AppRoutes
