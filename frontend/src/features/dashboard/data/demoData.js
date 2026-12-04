const numberFormatter = new Intl.NumberFormat('en-US')

/**
 * Everything below is illustrative demo data for the Module 01 interface
 * preview. It is never presented as live workspace data.
 */
export const DATE_RANGES = [
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
]

const RECENT_LEADS = [
  {
    id: 'lead-1',
    name: 'Maya Chen',
    company: 'Northstar Labs',
    title: 'VP Revenue Operations',
    score: 92,
    status: 'Qualified',
    source: 'LinkedIn',
    activity: '2h ago',
  },
  {
    id: 'lead-2',
    name: 'Daniel Okafor',
    company: 'Meridian Health',
    title: 'Head of Growth',
    score: 88,
    status: 'Qualified',
    source: 'Webinar',
    activity: '5h ago',
  },
  {
    id: 'lead-3',
    name: 'Sofia Ramirez',
    company: 'Cobalt Systems',
    title: 'Director of Sales',
    score: 84,
    status: 'Contacted',
    source: 'Direct outreach',
    activity: 'Yesterday',
  },
  {
    id: 'lead-4',
    name: 'Ethan Park',
    company: 'Arcadia Cloud',
    title: 'RevOps Lead',
    score: 79,
    status: 'Nurturing',
    source: 'Referral',
    activity: 'Yesterday',
  },
  {
    id: 'lead-5',
    name: 'Priya Nair',
    company: 'Helix Financial',
    title: 'VP Marketing',
    score: 76,
    status: 'Contacted',
    source: 'LinkedIn',
    activity: '2 days ago',
  },
  {
    id: 'lead-6',
    name: 'Lucas Meyer',
    company: 'Vertex Robotics',
    title: 'Sales Manager',
    score: 71,
    status: 'New',
    source: 'Event',
    activity: '2 days ago',
  },
  {
    id: 'lead-7',
    name: 'Amelia Brooks',
    company: 'Harborline',
    title: 'Chief Revenue Officer',
    score: 68,
    status: 'Nurturing',
    source: 'Direct outreach',
    activity: '3 days ago',
  },
  {
    id: 'lead-8',
    name: 'Noah Bennett',
    company: 'Fieldstone',
    title: 'Demand Generation Lead',
    score: 61,
    status: 'New',
    source: 'Referral',
    activity: '3 days ago',
  },
  {
    id: 'lead-9',
    name: 'Isla Campbell',
    company: 'Lumen Analytics',
    title: 'Head of Partnerships',
    score: 58,
    status: 'Disqualified',
    source: 'Other',
    activity: '4 days ago',
  },
]

const ACTIVITY = [
  {
    id: 'activity-1',
    type: 'enrichment',
    title: 'Enrichment finished',
    detail: '24 contacts at Northstar Labs received verified work emails.',
    time: '18m ago',
  },
  {
    id: 'activity-2',
    type: 'score',
    title: 'Lead qualified',
    detail: 'Maya Chen crossed the 90-point qualification threshold.',
    time: '42m ago',
  },
  {
    id: 'activity-3',
    type: 'campaign',
    title: 'Sequence launched',
    detail: '“Q4 CFO outbound” preview sequence was queued for 86 contacts.',
    time: '2h ago',
  },
  {
    id: 'activity-4',
    type: 'note',
    title: 'Note added',
    detail: 'Sofia Ramirez requested pricing detail before the next call.',
    time: '4h ago',
  },
  {
    id: 'activity-5',
    type: 'model',
    title: 'Scoring model updated',
    detail: 'Demo model v2 adjusted weight for recent buying signals.',
    time: 'Yesterday',
  },
]

const FOLLOW_UPS = [
  {
    id: 'follow-up-1',
    name: 'Maya Chen',
    company: 'Northstar Labs',
    action: 'Discovery call',
    channel: 'Video',
    when: 'Today',
    time: '2:30 PM',
  },
  {
    id: 'follow-up-2',
    name: 'Daniel Okafor',
    company: 'Meridian Health',
    action: 'Follow-up email',
    channel: 'Email',
    when: 'Today',
    time: '4:00 PM',
  },
  {
    id: 'follow-up-3',
    name: 'Sofia Ramirez',
    company: 'Cobalt Systems',
    action: 'Pricing review',
    channel: 'Call',
    when: 'Tomorrow',
    time: '9:15 AM',
  },
  {
    id: 'follow-up-4',
    name: 'Ethan Park',
    company: 'Arcadia Cloud',
    action: 'Nurture check-in',
    channel: 'Email',
    when: 'Tomorrow',
    time: '11:00 AM',
  },
]

const SOURCES = [
  { id: 'source-1', label: 'Direct outreach', value: 34 },
  { id: 'source-2', label: 'LinkedIn', value: 26 },
  { id: 'source-3', label: 'Referral', value: 18 },
  { id: 'source-4', label: 'Events', value: 12 },
  { id: 'source-5', label: 'Other', value: 10 },
]

const RANGE_DATA = {
  '7d': {
    comparison: 'vs previous 7 days',
    kpis: [
      {
        id: 'qualified',
        label: 'Qualified leads',
        value: '128',
        change: '+12.4%',
        direction: 'up',
        sentiment: 'positive',
        note: 'vs 114 last week',
        spark: [12, 16, 14, 20, 18, 24, 28],
      },
      {
        id: 'pipeline',
        label: 'Pipeline value',
        value: '$482K',
        change: '+8.1%',
        direction: 'up',
        sentiment: 'positive',
        note: 'vs $446K last week',
        spark: [30, 34, 32, 38, 41, 39, 46],
      },
      {
        id: 'reply',
        label: 'Reply rate',
        value: '18.4%',
        change: '+2.6 pts',
        direction: 'up',
        sentiment: 'positive',
        note: 'vs 15.8% last week',
        spark: [12, 14, 13, 15, 16, 17, 19],
      },
      {
        id: 'score',
        label: 'Average lead score',
        value: '72',
        suffix: '/100',
        change: '−1.8 pts',
        direction: 'down',
        sentiment: 'negative',
        note: 'vs 73.8 last week',
        spark: [76, 75, 74, 74, 73, 73, 72],
      },
    ],
    acquisition: {
      labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      newLeads: [18, 24, 21, 32, 28, 36, 41],
      qualified: [6, 9, 8, 14, 12, 17, 20],
    },
    sources: SOURCES,
    totalLeads: 128,
  },
  '30d': {
    comparison: 'vs previous 30 days',
    kpis: [
      {
        id: 'qualified',
        label: 'Qualified leads',
        value: '512',
        change: '+9.6%',
        direction: 'up',
        sentiment: 'positive',
        note: 'vs 467 previous period',
        spark: [54, 61, 58, 70, 68, 78, 84],
      },
      {
        id: 'pipeline',
        label: 'Pipeline value',
        value: '$1.94M',
        change: '+14.2%',
        direction: 'up',
        sentiment: 'positive',
        note: 'vs $1.70M previous period',
        spark: [120, 132, 129, 148, 155, 164, 178],
      },
      {
        id: 'reply',
        label: 'Reply rate',
        value: '16.9%',
        change: '+0.9 pts',
        direction: 'up',
        sentiment: 'positive',
        note: 'vs 16.0% previous period',
        spark: [14, 15, 15, 16, 16, 17, 17],
      },
      {
        id: 'score',
        label: 'Average lead score',
        value: '69',
        suffix: '/100',
        change: '+0.4 pts',
        direction: 'up',
        sentiment: 'positive',
        note: 'vs 68.6 previous period',
        spark: [66, 67, 67, 68, 68, 69, 69],
      },
    ],
    acquisition: {
      labels: ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4', 'Wk 5'],
      newLeads: [84, 112, 96, 138, 151],
      qualified: [28, 41, 34, 52, 61],
    },
    sources: SOURCES,
    totalLeads: 512,
  },
  '90d': {
    comparison: 'vs previous 90 days',
    kpis: [
      {
        id: 'qualified',
        label: 'Qualified leads',
        value: '1,486',
        change: '+21.7%',
        direction: 'up',
        sentiment: 'positive',
        note: 'vs 1,221 previous period',
        spark: [142, 158, 151, 170, 184, 192, 203],
      },
      {
        id: 'pipeline',
        label: 'Pipeline value',
        value: '$5.62M',
        change: '+18.4%',
        direction: 'up',
        sentiment: 'positive',
        note: 'vs $4.75M previous period',
        spark: [330, 362, 355, 398, 424, 451, 478],
      },
      {
        id: 'reply',
        label: 'Reply rate',
        value: '15.2%',
        change: '+1.1 pts',
        direction: 'up',
        sentiment: 'positive',
        note: 'vs 14.1% previous period',
        spark: [13, 13, 14, 14, 15, 15, 15],
      },
      {
        id: 'score',
        label: 'Average lead score',
        value: '71',
        suffix: '/100',
        change: '+2.3 pts',
        direction: 'up',
        sentiment: 'positive',
        note: 'vs 68.7 previous period',
        spark: [67, 68, 68, 69, 70, 70, 71],
      },
    ],
    acquisition: {
      labels: ['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'],
      newLeads: [212, 248, 236, 284, 301, 326],
      qualified: [72, 88, 81, 102, 111, 124],
    },
    sources: SOURCES,
    totalLeads: 1486,
  },
}

export const dashboardData = {
  ...RANGE_DATA,
  recentLeads: RECENT_LEADS,
  activity: ACTIVITY,
  followUps: FOLLOW_UPS,
}

export const STATUS_TONES = {
  Qualified: 'success',
  Contacted: 'brand',
  New: 'info',
  Nurturing: 'warning',
  Disqualified: 'danger',
}

export const CHANNEL_TONES = {
  Video: 'brand',
  Email: 'info',
  Call: 'success',
}

export function formatNumber(value) {
  return numberFormatter.format(value)
}

export const DEMO_NOTE =
  'Illustrative demo data for the Module 01 interface preview — not live CRM metrics.'
