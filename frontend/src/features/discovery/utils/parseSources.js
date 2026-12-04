const MANUAL_FIELDS = [
  'businessName',
  'website',
  'city',
  'state',
  'country',
  'industry',
  'phone',
  'email',
]

/**
 * Parses one business per line. Fields are optional and separated by pipes:
 * Name | website | city | state | country | industry | phone | email
 */
export function parseManualLines(text) {
  return String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const values = line.split('|').map((value) => value.trim())
      const entry = {}
      MANUAL_FIELDS.forEach((field, index) => {
        if (values[index]) entry[field] = values[index]
      })
      return entry
    })
    .filter((entry) => entry.businessName)
}

const HEADER_ALIASES = {
  'business name': 'businessName',
  business: 'businessName',
  company: 'businessName',
  'company name': 'businessName',
  name: 'businessName',
  website: 'website',
  url: 'website',
  domain: 'website',
  industry: 'industry',
  category: 'businessCategory',
  'business category': 'businessCategory',
  city: 'city',
  town: 'city',
  state: 'state',
  region: 'state',
  country: 'country',
  address: 'address',
  phone: 'phone',
  telephone: 'phone',
  email: 'email',
  'e-mail': 'email',
}

function splitCsvLine(line) {
  const values = []
  let value = ''
  let inQuotes = false
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index]
    if (char === '"') {
      if (inQuotes && line[index + 1] === '"') {
        value += '"'
        index += 1
      } else {
        inQuotes = !inQuotes
      }
    } else if (char === ',' && !inQuotes) {
      values.push(value.trim())
      value = ''
    } else {
      value += char
    }
  }
  values.push(value.trim())
  return values
}

/**
 * Parses pasted or uploaded CSV text. The first row is treated as a header and
 * known header names are mapped to the discovery field names.
 */
export function parseCsv(text) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
  if (lines.length < 2) return []

  const headers = splitCsvLine(lines[0]).map((header) => {
    const key = header.trim().toLowerCase()
    return HEADER_ALIASES[key] || header.trim()
  })

  return lines
    .slice(1)
    .map((line) => {
      const values = splitCsvLine(line)
      const row = {}
      headers.forEach((header, index) => {
        if (!header) return
        const value = values[index]
        if (value) row[header] = value
      })
      return row
    })
    .filter((row) => row.businessName)
}
