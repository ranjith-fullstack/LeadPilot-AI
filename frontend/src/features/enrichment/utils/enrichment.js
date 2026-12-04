export const ENRICHMENT_FIELD_OPTIONS = [
  {
    value: 'WEBSITE_METADATA',
    label: 'Website metadata',
    description: 'Title, meta description, canonical URL and language.',
  },
  {
    value: 'COMPANY_DESCRIPTION',
    label: 'Company description',
    description: 'Description, explicitly published industry and business category.',
  },
  {
    value: 'PUBLIC_CONTACT',
    label: 'Public contact details',
    description: 'Contact page, public email, phone, address and social profiles.',
  },
]

const FIELD_LABELS = {
  websiteTitle: 'Website title',
  metaDescription: 'Meta description',
  websiteLanguage: 'Website language',
  canonicalUrl: 'Canonical URL',
  contactPageUrl: 'Contact page URL',
  socialUrls: 'Social media URLs',
  companyDescription: 'Company description',
  industry: 'Industry',
  businessCategory: 'Business category',
  address: 'Public address',
  phone: 'Business phone',
  email: 'Business email',
}

const SOURCE_LABELS = {
  WEBSITE_METADATA: 'Website metadata',
  PUBLIC_CONTACT: 'Public contact page',
  STRUCTURED_DATA: 'Structured data (JSON-LD)',
}

export function fieldLabel(fieldName) {
  return FIELD_LABELS[fieldName] || fieldName
}

export function sourceTypeLabel(sourceType) {
  return SOURCE_LABELS[sourceType] || sourceType || 'Unknown source'
}

export function formatConfidence(value) {
  if (value === null || value === undefined) return 'Unavailable'
  return `${Math.round(Number(value) * 100)}%`
}

export function formatEnrichmentValue(fieldName, value) {
  if (value === null || value === undefined || value === '') return 'Unavailable'
  if (fieldName === 'socialUrls') {
    try {
      const parsed = JSON.parse(value)
      if (Array.isArray(parsed)) return parsed.join(', ')
    } catch {
      return String(value)
    }
  }
  return String(value)
}

export function formatDate(value) {
  if (!value) return 'Unavailable'
  return new Date(value).toLocaleString()
}

export function hostnameOf(url) {
  if (!url) return null
  try {
    return new URL(url).hostname
  } catch {
    return url
  }
}
