export const SUPPORTED_LOCALES = ['en', 'fr', 'es', 'de'] as const
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number]
export const DEFAULT_LOCALE: SupportedLocale = 'en'

/** Locales admins can translate forms into; the base row is always English. */
export const TRANSLATABLE_LOCALES = SUPPORTED_LOCALES.filter((locale) => locale !== DEFAULT_LOCALE)

export type TemplateTranslation = { name?: string }
export type FieldTranslation = {
  label?: string
  placeholder?: string
  choices?: Record<string, string>
}

export type TemplateTranslations = Record<string, TemplateTranslation>
export type FieldTranslations = Record<string, FieldTranslation>

/**
 * Turn any client-supplied locale ("fr-CA", "FR", "fr_FR") into a supported
 * two-letter code. Unknown or missing values fall back to English.
 */
export function normalizeLocale(raw: unknown): SupportedLocale {
  if (typeof raw !== 'string') return DEFAULT_LOCALE
  const base = raw.trim().toLowerCase().split(/[-_]/)[0]
  return (SUPPORTED_LOCALES as readonly string[]).includes(base)
    ? (base as SupportedLocale)
    : DEFAULT_LOCALE
}

/**
 * Translations may arrive as an object (Postgres json, already consumed by the
 * model) or a raw JSON string (SQLite text). Always return a plain object.
 */
export function parseJsonObject<T = any>(raw: unknown): Record<string, T> {
  if (!raw) return {}
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw)
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
    } catch {
      return {}
    }
  }
  return typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, T>) : {}
}

function cleanString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed.length ? trimmed : undefined
}

/**
 * Keep only supported, non-base locales with a non-empty name; drop everything
 * else so a bad payload can't pollute the stored JSON.
 */
export function sanitizeTemplateTranslations(raw: unknown): TemplateTranslations | null {
  const input = parseJsonObject(raw)
  const out: TemplateTranslations = {}
  for (const locale of TRANSLATABLE_LOCALES) {
    const name = cleanString(input[locale]?.name)
    if (name) out[locale] = { name }
  }
  return Object.keys(out).length ? out : null
}

export function sanitizeFieldTranslations(raw: unknown): FieldTranslations | null {
  const input = parseJsonObject(raw)
  const out: FieldTranslations = {}
  for (const locale of TRANSLATABLE_LOCALES) {
    const entry = input[locale]
    if (!entry || typeof entry !== 'object') continue
    const label = cleanString(entry.label)
    const placeholder = cleanString(entry.placeholder)
    const choices: Record<string, string> = {}
    const rawChoices = parseJsonObject<string>(entry.choices)
    for (const [value, labelValue] of Object.entries(rawChoices)) {
      const cleaned = cleanString(labelValue)
      if (cleaned) choices[String(value)] = cleaned
    }
    const hasChoices = Object.keys(choices).length > 0
    if (label || placeholder || hasChoices) {
      out[locale] = {
        ...(label ? { label } : {}),
        ...(placeholder ? { placeholder } : {}),
        ...(hasChoices ? { choices } : {}),
      }
    }
  }
  return Object.keys(out).length ? out : null
}

function localizedValue(
  translations: Record<string, any>,
  locale: string,
  key: string,
  base: string
): string {
  const value = translations[locale]?.[key]
  return typeof value === 'string' && value ? value : base
}

/**
 * Produce the widget-facing template for a locale: labels, names,
 * placeholders and option display labels are translated; field keys and
 * choice values stay language-neutral so submitted reports are comparable.
 */
export function localizeTemplateForWidget(template: any, locale: SupportedLocale) {
  const templateTranslations = parseJsonObject<TemplateTranslation>(template.translations)
  const fields = (template.fields ?? template.$relations?.fields ?? []) as any[]

  return {
    id: template.id,
    projectId: template.projectId,
    name: localizedValue(templateTranslations, locale, 'name', template.name),
    isDefault: !!template.isDefault,
    createdAt: template.createdAt?.toISO?.() ?? template.createdAt ?? null,
    updatedAt: template.updatedAt?.toISO?.() ?? template.updatedAt ?? null,
    fields: fields.map((field) => localizeFieldForWidget(field, locale)),
  }
}

export function localizeFieldForWidget(field: any, locale: SupportedLocale) {
  const fieldTranslations = parseJsonObject<FieldTranslation>(field.translations)
  const translation = fieldTranslations[locale] ?? {}
  const baseOptions = parseJsonObject<any>(field.options)
  const options: Record<string, any> = { ...baseOptions }

  if (translation.placeholder) options.placeholder = translation.placeholder

  const choices: string[] = Array.isArray(baseOptions.choices) ? baseOptions.choices : []
  if (choices.length) {
    const labels: Record<string, string> = {}
    for (const choice of choices) {
      labels[choice] = translation.choices?.[choice] || choice
    }
    options.choiceLabels = labels
  }

  return {
    id: field.id,
    reportTemplateId: field.reportTemplateId,
    key: field.key,
    label: translation.label || field.label,
    type: field.type,
    isRequired: !!field.isRequired,
    options,
    sortOrder: field.sortOrder,
    showIf: field.showIf ?? null,
  }
}
