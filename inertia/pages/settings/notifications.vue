<script setup lang="ts">
import { computed } from 'vue'
import { Head, useForm, usePage } from '@inertiajs/vue3'
import AppShell from '~/layouts/app_shell.vue'
import SettingsShell from '~/layouts/settings_shell.vue'
import TbButton from '~/components/ui/tb_button.vue'

defineOptions({ layout: AppShell })

const props = defineProps<{
  preferences: { notifyNewReport: boolean; notifyNewMessage: boolean }
}>()

const flash = computed(() => (usePage().flash as any) || {})

const form = useForm({
  notifyNewReport: props.preferences.notifyNewReport,
  notifyNewMessage: props.preferences.notifyNewMessage,
})

function submit() {
  form.patch('/settings/notifications', { preserveScroll: true })
}
</script>

<template>
  <Head title="Notifications" />

  <SettingsShell active="notifications">
    <div
      v-if="flash.success"
      class="mb-6 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
    >
      {{ flash.success }}
    </div>

    <div class="flex flex-col gap-1.5">
      <h1 class="font-heading text-[26px] font-bold tracking-[-0.26px] text-ink-900">
        Notifications
      </h1>
      <p class="font-heading text-[15px] text-ink-600">
        Choose which emails Trackboard sends you. In-app updates are always collected.
      </p>
    </div>

    <form class="mt-6 max-w-xl" @submit.prevent="submit">
      <div class="overflow-hidden rounded-2xl border border-hairline bg-white">
        <div
          class="flex items-center border-b border-hairline bg-surface px-5 py-3.5 font-heading text-[11px] font-bold tracking-[0.55px] text-label"
        >
          EMAIL
        </div>

        <label class="flex cursor-pointer items-start gap-4 border-b border-hairline p-6">
          <input
            v-model="form.notifyNewReport"
            type="checkbox"
            class="mt-1 size-4 rounded border-hairline text-accent focus:ring-accent"
          />
          <span>
            <span class="block font-heading text-[15px] font-medium text-ink-900">
              New reports
            </span>
            <span class="block font-heading text-[13px] text-ink-600">
              Email me when a report is submitted to a project I own.
            </span>
          </span>
        </label>

        <label class="flex cursor-pointer items-start gap-4 p-6">
          <input
            v-model="form.notifyNewMessage"
            type="checkbox"
            class="mt-1 size-4 rounded border-hairline text-accent focus:ring-accent"
          />
          <span>
            <span class="block font-heading text-[15px] font-medium text-ink-900">
              New replies
            </span>
            <span class="block font-heading text-[13px] text-ink-600">
              Email me when a reporter replies on a report assigned to me (or to the project owner
              when nobody is assigned).
            </span>
          </span>
        </label>
      </div>

      <div class="mt-6 flex justify-end">
        <TbButton variant="accent" size="xl" type="submit" :disabled="form.processing">
          Save preferences
        </TbButton>
      </div>
    </form>

    <p class="mt-4 max-w-xl font-heading text-[13px] text-ink-600">
      Account emails such as invitations and email-verification links are always sent.
    </p>
  </SettingsShell>
</template>
