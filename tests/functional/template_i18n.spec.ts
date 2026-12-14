import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import User from '#models/user'
import Project from '#models/project'
import ApiKey from '#models/api_key'

async function setup() {
  const admin = await User.create({
    email: `i18n-${Date.now()}@example.com`,
    password: 'password123',
    fullName: 'I18n Admin',
    role: 'admin',
  })
  const project = await Project.create({
    name: 'I18n Project',
    slug: `i18n-${Date.now()}`,
    ownerId: admin.id,
  })
  const { rawKey } = await ApiKey.generate(project.id, 'i18n')
  return { admin, project, rawKey }
}

test.group('Template i18n | widget config', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('serves localized template content for the requested locale', async ({ client, assert }) => {
    const { admin, project, rawKey } = await setup()

    const created = await client
      .post(`/api/projects/${project.id}/templates`)
      .loginAs(admin)
      .json({
        name: 'Bug Report',
        isDefault: true,
        translations: { fr: { name: 'Signalement de bug' }, en: { name: 'Ignored' } },
        fields: [
          {
            key: 'steps',
            label: 'Steps to reproduce',
            type: 'textarea',
            isRequired: true,
            translations: { fr: { label: 'Étapes', placeholder: 'Décrivez…' } },
          },
          {
            key: 'severity',
            label: 'Severity',
            type: 'select',
            isRequired: true,
            options: { choices: ['low', 'medium'] },
            translations: { fr: { label: 'Gravité', choices: { low: 'Faible' } } },
          },
        ],
      })
    created.assertStatus(201)

    // French
    const fr = await client.get(`/api/public/widget/config?key=${rawKey}&locale=fr`)
    fr.assertStatus(200)
    const frData = fr.body().data
    assert.equal(frData.locale, 'fr')
    assert.equal(frData.template.name, 'Signalement de bug')
    assert.equal(frData.template.fields[0].label, 'Étapes')
    assert.equal(frData.template.fields[0].options.placeholder, 'Décrivez…')
    assert.equal(frData.template.fields[1].label, 'Gravité')
    assert.deepEqual(frData.template.fields[1].options.choices, ['low', 'medium'])
    assert.deepEqual(frData.template.fields[1].options.choiceLabels, {
      low: 'Faible',
      medium: 'medium',
    })

    // Region variant resolves to the language
    const frCa = await client.get(`/api/public/widget/config?key=${rawKey}&locale=fr-CA`)
    assert.equal(frCa.body().data.locale, 'fr')
    assert.equal(frCa.body().data.template.name, 'Signalement de bug')

    // Locale without translations falls back to base content
    const de = await client.get(`/api/public/widget/config?key=${rawKey}&locale=de`)
    assert.equal(de.body().data.locale, 'de')
    assert.equal(de.body().data.template.name, 'Bug Report')
    assert.equal(de.body().data.template.fields[0].label, 'Steps to reproduce')

    // No locale → English default
    const none = await client.get(`/api/public/widget/config?key=${rawKey}`)
    assert.equal(none.body().data.locale, 'en')
    assert.equal(none.body().data.template.name, 'Bug Report')
  })

  test('update keeps translations and edits them', async ({ client, assert }) => {
    const { admin, project, rawKey } = await setup()

    const created = await client
      .post(`/api/projects/${project.id}/templates`)
      .loginAs(admin)
      .json({
        name: 'Feature Request',
        isDefault: true,
        translations: { fr: { name: 'Demande de fonctionnalité' } },
        fields: [{ key: 'title', label: 'Title', type: 'text', isRequired: true }],
      })
    const templateId = created.body().data.id

    const updated = await client
      .put(`/api/templates/${templateId}`)
      .loginAs(admin)
      .json({
        name: 'Feature Request',
        translations: { fr: { name: 'Suggestion' }, es: { name: 'Sugerencia' } },
        fields: [
          {
            key: 'title',
            label: 'Title',
            type: 'text',
            isRequired: true,
            translations: { fr: { label: 'Titre' } },
          },
        ],
      })
    updated.assertStatus(200)

    const fr = await client.get(`/api/public/widget/config?key=${rawKey}&locale=fr`)
    assert.equal(fr.body().data.template.name, 'Suggestion')
    assert.equal(fr.body().data.template.fields[0].label, 'Titre')

    const es = await client.get(`/api/public/widget/config?key=${rawKey}&locale=es`)
    assert.equal(es.body().data.template.name, 'Sugerencia')
    // Field translation missing for es → base label
    assert.equal(es.body().data.template.fields[0].label, 'Title')
  })

  test('admin API exposes translations for the editor', async ({ client, assert }) => {
    const { admin, project } = await setup()

    await client
      .post(`/api/projects/${project.id}/templates`)
      .loginAs(admin)
      .json({
        name: 'Bug Report',
        translations: { fr: { name: 'Bug' } },
        fields: [
          {
            key: 'title',
            label: 'Title',
            type: 'text',
            translations: { fr: { label: 'Titre' } },
          },
        ],
      })

    const list = await client.get(`/api/projects/${project.id}/templates`).loginAs(admin)
    list.assertStatus(200)
    const template = list.body().data[0]
    assert.deepEqual(template.translations, { fr: { name: 'Bug' } })
    assert.deepEqual(template.fields[0].translations, { fr: { label: 'Titre' } })
  })
})
