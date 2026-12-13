<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import AppShell from '~/layouts/app_shell.vue'
import SettingsShell from '~/layouts/settings_shell.vue'

defineOptions({ layout: AppShell })

type Capability = {
  capability: string
  description: string
  owner: boolean
  admin: boolean
  member: boolean
}

const props = defineProps<{
  capabilities: Capability[]
}>()

const roles: Array<{ key: 'owner' | 'admin' | 'member'; label: string; hint: string }> = [
  { key: 'owner', label: 'Owner', hint: 'Created the project' },
  { key: 'admin', label: 'Admin', hint: 'Can manage the team' },
  { key: 'member', label: 'Member', hint: 'Works the reports' },
]
</script>

<template>
  <Head title="Roles & Permissions" />

  <SettingsShell active="roles">
    <div class="flex flex-col gap-1.5">
      <h1 class="font-heading text-[26px] font-bold tracking-[-0.26px] text-ink-900">
        Roles &amp; Permissions
      </h1>
      <p class="font-heading text-[15px] text-ink-600">
        What each project role can do. Change someone's role under Team Members.
      </p>
    </div>

    <div class="mt-6 max-w-3xl overflow-hidden rounded-2xl border border-hairline bg-white">
      <div
        class="flex items-center border-b border-hairline bg-surface px-5 py-3.5 font-heading text-[11px] font-bold tracking-[0.55px] text-label"
      >
        PROJECT ACCESS
      </div>

      <table class="w-full border-collapse text-left">
        <thead>
          <tr class="border-b border-hairline">
            <th class="px-5 py-3 font-heading text-[12px] font-bold text-ink-600">Capability</th>
            <th
              v-for="role in roles"
              :key="role.key"
              class="w-24 px-3 py-3 text-center font-heading text-[12px] font-bold text-ink-600"
            >
              {{ role.label }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in props.capabilities"
            :key="row.capability"
            class="border-b border-hairline last:border-b-0"
          >
            <td class="px-5 py-3.5">
              <span class="block font-heading text-[14px] font-medium text-ink-900">
                {{ row.capability }}
              </span>
              <span class="block font-heading text-[12px] text-ink-600">{{ row.description }}</span>
            </td>
            <td v-for="role in roles" :key="role.key" class="px-3 py-3.5 text-center">
              <span
                v-if="row[role.key]"
                class="inline-flex size-5 items-center justify-center rounded-full bg-status-bg text-[12px] font-bold text-accent"
                :aria-label="`${role.label} can ${row.capability.toLowerCase()}`"
                >✓</span
              >
              <span
                v-else
                class="inline-flex size-5 items-center justify-center rounded-full bg-surface text-[12px] text-ink-300"
                :aria-label="`${role.label} cannot ${row.capability.toLowerCase()}`"
                >—</span
              >
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <p class="mt-4 max-w-3xl font-heading text-[13px] text-ink-600">
      The last owner of a project cannot be removed or demoted. Global admins on this Trackboard
      instance can access every project regardless of these roles.
    </p>
  </SettingsShell>
</template>
