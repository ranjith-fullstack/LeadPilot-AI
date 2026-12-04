import {
  BarChart3,
  Bot,
  Building2,
  Columns3,
  CreditCard,
  FileText,
  Gauge,
  Layers,
  Receipt,
  LayoutDashboard,
  Mail,
  MailCheck,
  Megaphone,
  Radar,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  Workflow,
} from 'lucide-react'

/**
 * The single source of truth for the sidebar, mobile drawer and breadcrumbs.
 * Every `to` value has a matching route in AppRoutes — no dead links.
 */
export const navigationSections = [
  {
    id: 'workspace',
    label: 'Workspace',
    items: [
      { label: 'Overview', to: '/', icon: LayoutDashboard, end: true },
      { label: 'Leads', to: '/leads', icon: Users },
      { label: 'Lead Discovery', to: '/discovery', icon: Radar },
      { label: 'Enrichment', to: '/enrichment', icon: Sparkles },
      { label: 'Email Verification', to: '/verification', icon: MailCheck },
      { label: 'AI Scoring', to: '/scoring', icon: Gauge },
      { label: 'CRM Pipeline', to: '/pipeline', icon: Columns3 },
      { label: 'Proposals', to: '/proposals', icon: FileText },
      { label: 'Invoices', to: '/invoices', icon: Receipt },
    ],
  },
  {
    id: 'outreach',
    label: 'Outreach',
    items: [
      { label: 'Campaigns', to: '/campaigns', icon: Megaphone },
      { label: 'Email Studio', to: '/email-studio', icon: Mail },
      { label: 'Automations', to: '/automations', icon: Workflow },
    ],
  },
  {
    id: 'intelligence',
    label: 'Intelligence',
    items: [
      { label: 'AI Assistant', to: '/assistant', icon: Bot, tag: 'Beta' },
      { label: 'Analytics', to: '/analytics', icon: BarChart3 },
    ],
  },
  {
    id: 'system',
    label: 'System',
    items: [
      { label: 'Organizations', to: '/organizations', icon: Building2 },
      { label: 'Billing', to: '/billing', icon: CreditCard },
      { label: 'Settings', to: '/settings', icon: Settings, end: true },
      { label: 'Organization settings', to: '/settings/organization', icon: Building2 },
      { label: 'Team', to: '/settings/team', icon: Users },
      { label: 'Permissions', to: '/settings/permissions', icon: ShieldCheck },
    ],
  },
]

/**
 * Platform-only navigation. Rendered by the sidebar only for users with the
 * super-admin flag; the API enforces the same rule independently.
 */
export const adminNavigationSection = {
  id: 'admin',
  label: 'Platform administration',
  items: [
    { label: 'Admin dashboard', to: '/admin/dashboard', icon: ShieldCheck },
    { label: 'All organizations', to: '/admin/organizations', icon: Building2 },
    { label: 'Subscriptions', to: '/admin/subscriptions', icon: CreditCard },
    { label: 'Plans', to: '/admin/plans', icon: Layers },
  ],
}

export const navigationItems = navigationSections.flatMap((section) =>
  section.items.map((item) => ({ ...item, section })),
)

/**
 * Find the navigation entry for a pathname. Used by the breadcrumb trail.
 * @param {string} pathname
 */
export function findNavigationItem(pathname) {
  return navigationItems.find((item) =>
    item.end ? pathname === item.to : pathname.startsWith(item.to),
  )
}
