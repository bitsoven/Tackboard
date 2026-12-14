<script setup lang="ts">
import { ref, computed } from 'vue'
import { Head, router, usePage } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import { VueDraggableNext } from 'vue-draggable-next'
import AppShell from '~/layouts/app_shell.vue'

defineOptions({ layout: AppShell })

type Locale = 'fr' | 'es' | 'de'
type ActiveLocale = 'en' | Locale

type FieldTranslation = {
  label: string
  placeholder: string
  choices: Record<string, string>
}

type FieldTranslations = Record<ActiveLocale, FieldTranslation>

type TemplateTranslation = {
  name: string
}

type TemplateTranslations = Record<ActiveLocale, TemplateTranslation>

type TemplateFieldDraft = {
  _uid: string
  key: string
  label: string
  type: string
  isRequired: boolean
  options: any
  sortOrder: number
  choicesText?: string
  translations: FieldTranslations
}

type TemplateProp = {
  id: number
  projectId: number
  name: string
  isDefault: boolean
  translations?: Partial<Record<Locale, { name?: string }>>
  fields: Array<{
    id: number
    key: string
    label: string
    type: string
    isRequired: boolean
    options: any
    sortOrder: number
    translations?: Partial<
      Record<Locale, { label?: string; placeholder?: string; choices?: Record<string, string> }>
    >
  }>
} | null

const locales: Array<{ code: Locale; label: string }> = [
  { code: 'fr', label: 'Français' },
  { code: 'es', label: 'Español' },
  { code: 'de', label: 'Deutsch' },
]

const languageTabs: Array<{ code: ActiveLocale; label: string }> = [
  { code: 'en', label: 'Base (English)' },
  ...locales,
]

function emptyFieldTranslations(
  source?: Partial<
    Record<Locale, { label?: string; placeholder?: string; choices?: Record<string, string> }>
  >
): FieldTranslations {
  const result: FieldTranslations = {
    en: { label: '', placeholder: '', choices: {} },
    fr: { label: '', placeholder: '', choices: {} },
    es: { label: '', placeholder: '', choices: {} },
    de: { label: '', placeholder: '', choices: {} },
  }
  for (const { code } of locales) {
    const t = source?.[code]
    result[code] = {
      label: t?.label ?? '',
      placeholder: t?.placeholder ?? '',
      choices: { ...(t?.choices ?? {}) },
    }
  }
  return result
}

function emptyTemplateTranslations(
  source?: Partial<Record<Locale, { name?: string }>>
): TemplateTranslations {
  const result: TemplateTranslations = {
    en: { name: '' },
    fr: { name: '' },
    es: { name: '' },
    de: { name: '' },
  }
  for (const { code } of locales) {
    result[code] = { name: source?.[code]?.name ?? '' }
  }
  return result
}

const props = defineProps<{
  project: { id: number; name: string; slug: string }
  template: TemplateProp
}>()

const isEditing = computed(() => !!props.template)

const fieldTypes = [
  'text',
  'textarea',
  'select',
  'radio',
  'checkbox',
  'number',
  'date',
  'file',
  'severity-scale',
] as const

const page = usePage<any>()
const formErrors = computed(() => page.props.errors ?? {})

const name = ref(props.template?.name ?? '')
const isDefault = ref(props.template?.isDefault ?? false)
const selectedIndex = ref<number | null>(null)
const isDragging = ref(false)
const activeLocale = ref<ActiveLocale>('en')
const templateTranslations = ref<TemplateTranslations>(
  emptyTemplateTranslations(props.template?.translations)
)

const activeLocaleLabel = computed(
  () => languageTabs.find((tab) => tab.code === activeLocale.value)?.label ?? ''
)

function uid() {
  return Math.random().toString(36).slice(2, 9)
}

const fields = ref<TemplateFieldDraft[]>(
  (props.template?.fields ?? []).map((f, idx) => ({
    _uid: uid(),
    key: f.key,
    label: f.label,
    type: f.type,
    isRequired: !!f.isRequired,
    options: f.options ?? {},
    sortOrder: f.sortOrder ?? idx,
    choicesText: Array.isArray(f.options?.choices) ? f.options.choices.join(', ') : '',
    translations: emptyFieldTranslations(f.translations),
  }))
)

if (fields.value.length === 0) {
  fields.value.push({
    _uid: uid(),
    key: 'title',
    label: 'Title',
    type: 'text',
    isRequired: true,
    options: {},
    sortOrder: 0,
    choicesText: '',
    translations: emptyFieldTranslations(),
  })
}

function addField() {
  activeLocale.value = 'en'
  fields.value.push({
    _uid: uid(),
    key: `field_${fields.value.length + 1}`,
    label: `Field ${fields.value.length + 1}`,
    type: 'text',
    isRequired: false,
    options: {},
    sortOrder: fields.value.length,
    choicesText: '',
    translations: emptyFieldTranslations(),
  })
}

function removeField(index: number) {
  fields.value.splice(index, 1)
}

function syncSortOrder() {
  fields.value.forEach((f, idx) => (f.sortOrder = idx))
}

function onDragStart() {
  isDragging.value = true
}

function onDragEnd() {
  isDragging.value = false
  syncSortOrder()
}

function selectField(idx: number) {
  if (!isDragging.value) selectedIndex.value = idx
}

function baseChoices(field: TemplateFieldDraft): string[] {
  if (!['select', 'radio', 'checkbox'].includes(field.type)) return []
  const text = field.choicesText ?? ''
  if (text.trim()) {
    return text
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  }
  return Array.isArray(field.options?.choices) ? field.options.choices.map(String) : []
}

function serializeTemplateTranslations() {
  const result: Record<string, { name: string }> = {}
  for (const { code } of locales) {
    const value = templateTranslations.value[code].name.trim()
    if (value) result[code] = { name: value }
  }
  return result
}

function serializeFieldTranslations(field: TemplateFieldDraft) {
  const result: Record<string, any> = {}
  const choices = baseChoices(field)
  for (const { code } of locales) {
    const t = field.translations[code]
    const entry: any = {}
    const label = t.label.trim()
    if (label) entry.label = label
    const placeholder = t.placeholder.trim()
    if (placeholder) entry.placeholder = placeholder
    const localizedChoices: Record<string, string> = {}
    for (const choice of choices) {
      const localized = (t.choices?.[choice] ?? '').trim()
      if (localized) localizedChoices[choice] = localized
    }
    if (Object.keys(localizedChoices).length) entry.choices = localizedChoices
    if (Object.keys(entry).length) result[code] = entry
  }
  return result
}

function buildPayload() {
  syncSortOrder()
  return {
    name: name.value,
    isDefault: isDefault.value,
    translations: serializeTemplateTranslations(),
    fields: fields.value.map((f) => {
      const opts: any = { ...(f.options ?? {}) }
      // Handle choices text for select/radio/checkbox
      if (['select', 'radio', 'checkbox'].includes(f.type)) {
        const text = (f.choicesText ?? '') as string
        if (text.trim()) {
          opts.choices = text
            .split(',')
            .map((s: string) => s.trim())
            .filter(Boolean)
        } else if (opts.choices) {
          // keep existing
        } else {
          opts.choices = []
        }
      }
      // Cleanup temporary
      const { choicesText, ...rest } = f as any
      return {
        key: rest.key,
        label: rest.label,
        type: rest.type,
        isRequired: rest.isRequired,
        is_required: rest.isRequired,
        options: opts,
        sortOrder: rest.sortOrder,
        sort_order: rest.sortOrder,
        showIf: rest.showIf ?? null,
        show_if: rest.showIf ?? null,
        translations: serializeFieldTranslations(f),
      }
    }),
  }
}

function submit() {
  const payload = buildPayload()
  if (isEditing.value) {
    router.put(`/templates/${props.template!.id}`, payload as any)
  } else {
    router.post(`/projects/${props.project.id}/templates`, payload as any)
  }
}

const hasErrors = computed(() => Object.keys(formErrors.value).length > 0)
</script>

<template>
  <Head :title="isEditing ? `Edit ${props.template?.name}` : 'New template'" />

  <div class="mx-auto max-w-5xl">
    <div class="mb-6">
      <Link
        :href="`/projects/${props.project.id}/templates`"
        class="text-sm text-ink-600 hover:underline"
        >← Back to templates</Link
      >
      <h1 class="text-2xl font-semibold mt-2">
        {{ isEditing ? 'Edit template' : 'New template' }} — {{ props.project.name }}
      </h1>
    </div>

    <div
      v-if="hasErrors"
      class="mb-4 p-3 border border-red-200 bg-red-50 rounded text-sm text-red-700"
    >
      <div v-for="(msg, key) in formErrors" :key="String(key)">{{ key }}: {{ msg }}</div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-5 gap-6">
      <div class="lg:col-span-3 bg-white border border-hairline rounded-xl p-5 space-y-4">
        <div class="flex flex-wrap items-center gap-1.5 border-b border-hairline pb-3">
          <button
            v-for="tab in languageTabs"
            :key="tab.code"
            type="button"
            class="px-3 py-1.5 text-sm rounded-md border transition-colors"
            :class="
              activeLocale === tab.code
                ? 'border-accent bg-status-bg font-medium text-ink-900'
                : 'border-hairline bg-white text-ink-600 hover:bg-surface'
            "
            @click="activeLocale = tab.code"
          >
            {{ tab.label }}
          </button>
        </div>

        <template v-if="activeLocale === 'en'">
          <div>
            <label class="block text-sm font-medium mb-1">Template name</label>
            <input
              v-model="name"
              class="w-full border border-hairline rounded-md px-3 py-2"
              placeholder="Bug Report"
            />
          </div>

          <label class="flex items-center gap-2.5 text-sm text-ink-900">
            <input
              v-model="isDefault"
              type="checkbox"
              class="h-4 w-4 rounded border-hairline text-accent focus:ring-accent focus:ring-2"
            />
            Set as default template for this project
          </label>

          <div class="flex items-center justify-between mt-6">
            <h2 class="font-medium">Fields (drag to reorder)</h2>
            <button
              type="button"
              class="text-sm px-3 py-1 border border-hairline rounded-md bg-white hover:bg-surface text-ink-900"
              @click="addField"
            >
              + Add field
            </button>
          </div>

          <VueDraggableNext
            v-model="fields"
            handle=".drag-handle"
            ghost-class="tb-ghost"
            chosen-class="tb-chosen"
            drag-class="tb-drag"
            animation="200"
            item-key="_uid"
            class="space-y-3"
            @start="onDragStart"
            @end="onDragEnd"
          >
            <div
              v-for="(field, idx) in fields"
              :key="field._uid"
              class="border rounded-lg p-3 bg-surface transition-all"
              :class="[
                selectedIndex === idx
                  ? 'ring-2 ring-accent border-accent bg-status-bg'
                  : 'border-hairline hover:border-hairline',
                isDragging ? 'cursor-grabbing' : 'cursor-pointer',
              ]"
              @click="selectField(idx)"
            >
              <div class="flex items-start gap-3">
                <span
                  class="flex items-center justify-center h-6 w-6 rounded-full bg-surface border border-hairline text-xs font-medium text-ink-600 shrink-0 mt-6"
                  >{{ idx + 1 }}</span
                >
                <span class="drag-handle cursor-move text-ink-300 mt-7 select-none">⋮⋮</span>
                <div class="flex-1 grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label class="block text-xs font-medium text-ink-900">Key (a-z, _, 0-9)</label>
                    <input
                      v-model="field.key"
                      class="w-full border border-hairline rounded-md px-3 py-2 text-sm bg-white"
                      placeholder="title"
                    />
                  </div>
                  <div>
                    <label class="block text-xs font-medium text-ink-900">Label</label>
                    <input
                      v-model="field.label"
                      class="w-full border border-hairline rounded-md px-3 py-2 text-sm bg-white"
                      placeholder="Title"
                    />
                  </div>
                  <div>
                    <label class="block text-xs font-medium text-ink-900">Type</label>
                    <select
                      v-model="field.type"
                      class="w-full border border-hairline rounded-md px-3 py-2 text-sm bg-white"
                    >
                      <option v-for="t in fieldTypes" :key="t" :value="t">{{ t }}</option>
                    </select>
                  </div>
                  <div class="flex items-end gap-2">
                    <label class="flex items-center gap-1.5 text-sm text-ink-900 mt-4">
                      <input
                        v-model="field.isRequired"
                        type="checkbox"
                        class="h-4 w-4 rounded border-hairline text-accent focus:ring-accent focus:ring-2"
                      />
                      Required
                    </label>
                  </div>

                  <div
                    v-if="['select', 'radio', 'checkbox'].includes(field.type)"
                    class="md:col-span-2"
                  >
                    <label class="block text-xs font-medium text-ink-900"
                      >Choices (comma-separated)</label
                    >
                    <input
                      v-model="(field as any).choicesText"
                      class="w-full border border-hairline rounded-md px-3 py-2 text-sm bg-white"
                      placeholder="low, medium, high"
                    />
                    <p class="text-xs text-ink-600 mt-1">
                      Used for select / radio / multi-checkbox
                    </p>
                  </div>

                  <div v-if="field.type === 'number'" class="md:col-span-2 flex gap-3">
                    <div class="flex-1">
                      <label class="block text-xs font-medium text-ink-900">Min</label>
                      <input
                        :value="field.options?.min ?? ''"
                        type="number"
                        class="w-full border border-hairline rounded-md px-3 py-2 text-sm bg-white"
                        @input="
                          field.options = {
                            ...(field.options ?? {}),
                            min:
                              ($event.target as HTMLInputElement).value === ''
                                ? undefined
                                : Number(($event.target as HTMLInputElement).value),
                          }
                        "
                      />
                    </div>
                    <div class="flex-1">
                      <label class="block text-xs font-medium text-ink-900">Max</label>
                      <input
                        :value="field.options?.max ?? ''"
                        type="number"
                        class="w-full border border-hairline rounded-md px-3 py-2 text-sm bg-white"
                        @input="
                          field.options = {
                            ...(field.options ?? {}),
                            max:
                              ($event.target as HTMLInputElement).value === ''
                                ? undefined
                                : Number(($event.target as HTMLInputElement).value),
                          }
                        "
                      />
                    </div>
                  </div>

                  <div v-if="field.type === 'severity-scale'" class="md:col-span-2 flex gap-3">
                    <div class="flex-1">
                      <label class="block text-xs font-medium text-ink-900">Scale min</label>
                      <input
                        :value="field.options?.scaleMin ?? 1"
                        type="number"
                        class="w-full border border-hairline rounded-md px-3 py-2 text-sm bg-white"
                        @input="
                          field.options = {
                            ...(field.options ?? {}),
                            scaleMin: Number(($event.target as HTMLInputElement).value),
                          }
                        "
                      />
                    </div>
                    <div class="flex-1">
                      <label class="block text-xs font-medium text-ink-900">Scale max</label>
                      <input
                        :value="field.options?.scaleMax ?? 5"
                        type="number"
                        class="w-full border border-hairline rounded-md px-3 py-2 text-sm bg-white"
                        @input="
                          field.options = {
                            ...(field.options ?? {}),
                            scaleMax: Number(($event.target as HTMLInputElement).value),
                          }
                        "
                      />
                    </div>
                  </div>

                  <div v-if="['text', 'textarea'].includes(field.type)" class="md:col-span-2">
                    <label class="block text-xs font-medium text-ink-900"
                      >Max length (optional)</label
                    >
                    <input
                      :value="field.options?.maxLength ?? ''"
                      type="number"
                      class="w-full border border-hairline rounded-md px-3 py-2 text-sm bg-white"
                      placeholder="500"
                      @input="
                        field.options = {
                          ...(field.options ?? {}),
                          maxLength:
                            ($event.target as HTMLInputElement).value === ''
                              ? undefined
                              : Number(($event.target as HTMLInputElement).value),
                        }
                      "
                    />
                  </div>
                </div>
                <button
                  type="button"
                  class="text-sm text-red-600 hover:underline bg-transparent"
                  @click="removeField(idx)"
                >
                  Remove
                </button>
              </div>
            </div>
          </VueDraggableNext>
        </template>

        <template v-else>
          <div>
            <label class="block text-sm font-medium mb-1">
              Template name ({{ activeLocaleLabel }})
            </label>
            <input
              v-model="templateTranslations[activeLocale].name"
              class="w-full border border-hairline rounded-md px-3 py-2"
              :placeholder="name || 'Bug Report'"
            />
            <p class="text-xs text-ink-600 mt-1">Base: {{ name || '—' }}</p>
          </div>

          <div v-if="fields.length === 0" class="text-sm text-ink-600 py-4 text-center">
            No fields to translate — add a field on the Base tab.
          </div>

          <div
            v-for="field in fields"
            :key="field._uid"
            class="border border-hairline rounded-lg p-3 bg-surface space-y-3"
          >
            <div class="flex items-center gap-2 text-xs">
              <span class="font-medium text-ink-900">{{ field.label || field.key }}</span>
              <span class="text-ink-600">({{ field.key }})</span>
            </div>

            <div>
              <label class="block text-xs font-medium text-ink-900">
                Label ({{ activeLocaleLabel }})
              </label>
              <input
                v-model="field.translations[activeLocale].label"
                class="w-full border border-hairline rounded-md px-3 py-2 text-sm bg-white"
                :placeholder="field.label || field.key"
              />
            </div>

            <div v-if="['text', 'textarea'].includes(field.type) || field.options?.placeholder">
              <label class="block text-xs font-medium text-ink-900">
                Placeholder ({{ activeLocaleLabel }})
              </label>
              <input
                v-model="field.translations[activeLocale].placeholder"
                class="w-full border border-hairline rounded-md px-3 py-2 text-sm bg-white"
                :placeholder="field.options?.placeholder || field.label"
              />
            </div>

            <div v-if="baseChoices(field).length" class="space-y-2">
              <p class="text-xs font-medium text-ink-900">Choices ({{ activeLocaleLabel }})</p>
              <div
                v-for="choice in baseChoices(field)"
                :key="choice"
                class="flex items-center gap-2"
              >
                <span class="text-xs text-ink-600 flex-1 truncate">{{ choice }}</span>
                <input
                  v-model="field.translations[activeLocale].choices[choice]"
                  class="flex-1 border border-hairline rounded-md px-3 py-2 text-sm bg-white"
                  :placeholder="choice"
                />
              </div>
            </div>
          </div>
        </template>

        <div class="flex gap-3 pt-4">
          <button
            type="button"
            class="px-4 py-2 bg-accent text-white rounded-md hover:bg-accent-strong text-sm"
            @click="submit"
          >
            {{ isEditing ? 'Update template' : 'Create template' }}
          </button>
          <Link
            :href="`/projects/${props.project.id}/templates`"
            class="px-4 py-2 border border-hairline rounded-md bg-white text-ink-900 hover:bg-surface text-sm"
            >Cancel</Link
          >
        </div>
      </div>

      <div class="lg:col-span-2">
        <div class="bg-white border border-hairline rounded-xl overflow-hidden lg:sticky lg:top-6">
          <div class="px-4 py-3 border-b border-hairline bg-surface">
            <h3 class="text-sm font-semibold">Live preview</h3>
            <p class="text-xs text-ink-600 mt-0.5">How reporters will see this template</p>
          </div>
          <div class="p-4 space-y-4">
            <div v-if="fields.length === 0" class="text-sm text-ink-600 py-8 text-center">
              No fields — add one to preview
            </div>
            <div v-else class="space-y-4">
              <div v-for="(field, i) in fields" :key="field.key || String(i)" class="space-y-1">
                <label class="block text-xs font-medium text-ink-900"
                  >{{ field.label }}
                  <span v-if="field.isRequired" class="text-red-500">*</span></label
                >
                <input
                  v-if="field.type === 'text'"
                  disabled
                  :placeholder="field.label"
                  class="w-full border border-hairline rounded-md px-3 py-2 text-sm bg-surface text-ink-600"
                />
                <textarea
                  v-else-if="field.type === 'textarea'"
                  disabled
                  :placeholder="field.label"
                  rows="2"
                  class="w-full border border-hairline rounded-md px-3 py-2 text-sm bg-surface text-ink-600"
                ></textarea>
                <select
                  v-else-if="field.type === 'select'"
                  disabled
                  class="w-full border border-hairline rounded-md px-3 py-2 text-sm bg-surface text-ink-600"
                >
                  <option>{{ (field as any).choicesText || '— Select —' }}</option>
                </select>
                <div v-else-if="field.type === 'radio'" class="space-y-1">
                  <label
                    v-for="c in ((field as any).choicesText || '').split(',').filter(Boolean)"
                    :key="c"
                    class="flex items-center gap-2 text-sm text-ink-900"
                    ><input type="radio" disabled /> {{ c.trim() }}</label
                  >
                  <span v-if="!(field as any).choicesText" class="text-xs text-ink-300"
                    >No choices</span
                  >
                </div>
                <div v-else-if="field.type === 'checkbox'" class="space-y-1">
                  <label
                    v-for="c in ((field as any).choicesText || '').split(',').filter(Boolean)"
                    :key="c"
                    class="flex items-center gap-2 text-sm text-ink-900"
                    ><input type="checkbox" disabled /> {{ c.trim() }}</label
                  >
                  <span v-if="!(field as any).choicesText" class="text-xs text-ink-300"
                    >No choices</span
                  >
                </div>
                <input
                  v-else-if="field.type === 'number'"
                  disabled
                  type="number"
                  :placeholder="`Min ${field.options?.min ?? ''} — Max ${field.options?.max ?? ''}`"
                  class="w-full border border-hairline rounded-md px-3 py-2 text-sm bg-surface"
                />
                <input
                  v-else-if="field.type === 'date'"
                  disabled
                  type="date"
                  class="w-full border border-hairline rounded-md px-3 py-2 text-sm bg-surface"
                />
                <input
                  v-else-if="field.type === 'file'"
                  disabled
                  type="file"
                  class="w-full text-sm"
                />
                <div v-else-if="field.type === 'severity-scale'" class="flex gap-1">
                  <span
                    v-for="n in (field.options?.scaleMax ?? 5) - (field.options?.scaleMin ?? 1) + 1"
                    :key="n"
                    class="flex-1 h-8 rounded bg-surface border border-hairline flex items-center justify-center text-xs"
                    >{{ (field.options?.scaleMin ?? 1) + n - 1 }}</span
                  >
                </div>
                <span v-else class="text-xs text-ink-300"
                  >Preview for {{ field.type }} — {{ field.key }}</span
                >
              </div>
              <div class="pt-2">
                <button
                  disabled
                  class="w-full py-2 rounded-md bg-accent text-white text-sm font-medium opacity-60"
                >
                  Submit report
                </button>
              </div>
            </div>
          </div>
        </div>
        <div class="mt-4 p-3 border border-hairline rounded-lg bg-surface">
          <p class="text-xs font-medium mb-1">Payload preview</p>
          <pre class="whitespace-pre-wrap break-words text-[11px] leading-relaxed">{{
            JSON.stringify(buildPayload(), null, 2)
          }}</pre>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tb-ghost {
  opacity: 0.5;
}
.tb-chosen {
  border-color: #4c3fe0 !important;
  background-color: #f3f1ff !important;
  box-shadow: 0 0 0 2px #4c3fe0;
}
.tb-drag {
  opacity: 0.8;
  transform: rotate(1deg);
  box-shadow:
    0 10px 15px -3px rgb(0 0 0 / 0.1),
    0 4px 6px -4px rgb(0 0 0 / 0.1);
}
</style>
