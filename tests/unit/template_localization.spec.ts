import { test } from '@japa/runner'
import {
  localizeFieldForWidget,
  localizeTemplateForWidget,
  normalizeLocale,
  sanitizeFieldTranslations,
  sanitizeTemplateTranslations,
} from '#services/template_localization_service'

test.group('Template localization | locale handling', () => {
  test('normalizes locale codes and falls back to English', ({ assert }) => {
    assert.equal(normalizeLocale('fr'), 'fr')
    assert.equal(normalizeLocale('fr-CA'), 'fr')
    assert.equal(normalizeLocale('FR'), 'fr')
    assert.equal(normalizeLocale('es_MX'), 'es')
    assert.equal(normalizeLocale('pt-BR'), 'en')
    assert.equal(normalizeLocale(''), 'en')
    assert.equal(normalizeLocale(undefined), 'en')
    assert.equal(normalizeLocale(42), 'en')
  })

  test('sanitizes template translations', ({ assert }) => {
    assert.deepEqual(
      sanitizeTemplateTranslations({
        fr: { name: '  Signaler un bug  ' },
        en: { name: 'Ignored base locale' },
        de: { name: '   ' },
        xx: { name: 'Unsupported' },
      }),
      { fr: { name: 'Signaler un bug' } }
    )
    assert.isNull(sanitizeTemplateTranslations({}))
    assert.isNull(sanitizeTemplateTranslations(null))
    assert.isNull(sanitizeTemplateTranslations('not json'))
  })

  test('sanitizes field translations including choice labels', ({ assert }) => {
    assert.deepEqual(
      sanitizeFieldTranslations(
        JSON.stringify({
          fr: {
            label: ' Gravité ',
            placeholder: '',
            choices: { low: 'Faible', high: '  ', medium: 'Moyen' },
          },
          xx: { label: 'Nope' },
        })
      ),
      { fr: { label: 'Gravité', choices: { low: 'Faible', medium: 'Moyen' } } }
    )
    assert.isNull(sanitizeFieldTranslations({ fr: { label: '   ' } }))
  })
})

test.group('Template localization | widget resolution', () => {
  const template = {
    id: 1,
    projectId: 2,
    name: 'Bug Report',
    isDefault: true,
    translations: { fr: { name: 'Signalement de bug' } },
    fields: [
      {
        id: 10,
        reportTemplateId: 1,
        key: 'steps',
        label: 'Steps to reproduce',
        type: 'textarea',
        isRequired: true,
        sortOrder: 0,
        showIf: null,
        options: null,
        translations: { fr: { label: 'Étapes', placeholder: 'Décrivez…' } },
      },
      {
        id: 11,
        reportTemplateId: 1,
        key: 'severity',
        label: 'Severity',
        type: 'select',
        isRequired: true,
        sortOrder: 1,
        showIf: null,
        options: { choices: ['low', 'medium', 'high'] },
        translations: { fr: { label: 'Gravité', choices: { low: 'Faible', high: 'Élevé' } } },
      },
      {
        id: 12,
        reportTemplateId: 1,
        key: 'extra',
        label: 'Extra notes',
        type: 'text',
        isRequired: false,
        sortOrder: 2,
        showIf: null,
        options: { placeholder: 'Anything else' },
        translations: null,
      },
    ],
  }

  test('resolves French content and keeps values language-neutral', ({ assert }) => {
    const localized = localizeTemplateForWidget(template, 'fr')
    assert.equal(localized.name, 'Signalement de bug')

    const [steps, severity] = localized.fields
    assert.equal(steps.key, 'steps')
    assert.equal(steps.label, 'Étapes')
    assert.equal(steps.options.placeholder, 'Décrivez…')

    assert.equal(severity.label, 'Gravité')
    // Values stay base (what gets validated and stored), labels are translated.
    assert.deepEqual(severity.options.choices, ['low', 'medium', 'high'])
    assert.deepEqual(severity.options.choiceLabels, {
      low: 'Faible',
      medium: 'medium',
      high: 'Élevé',
    })
  })

  test('falls back field by field when a translation is missing', ({ assert }) => {
    const localized = localizeTemplateForWidget(template, 'fr')
    const extra = localized.fields[2]
    assert.equal(extra.label, 'Extra notes')
    assert.equal(extra.options.placeholder, 'Anything else')
  })

  test('returns the base content for a locale without translations', ({ assert }) => {
    const localized = localizeTemplateForWidget(template, 'de')
    assert.equal(localized.name, 'Bug Report')
    assert.equal(localized.fields[0].label, 'Steps to reproduce')
    // No translated choice labels: the widget falls back to the value itself.
    assert.deepEqual(localized.fields[1].options.choiceLabels, {
      low: 'low',
      medium: 'medium',
      high: 'high',
    })
  })

  test('tolerates string-encoded JSON columns (SQLite) and missing options', ({ assert }) => {
    const field = localizeFieldForWidget(
      {
        id: 1,
        key: 'k',
        label: 'Label',
        type: 'text',
        reportTemplateId: 1,
        sortOrder: 0,
        options: null,
        translations: JSON.stringify({ fr: { label: 'Libellé' } }),
      },
      'fr'
    )
    assert.equal(field.label, 'Libellé')
    assert.isUndefined(field.options.choiceLabels)
  })
})
