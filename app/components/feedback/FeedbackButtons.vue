<script setup lang="ts">
import type { FeedbackSignal, FeedbackType } from '#shared/types/domain'
import { FEEDBACK_SIGNALS } from '#shared/types/domain'

const props = defineProps<{
  /** Seconds remaining per signal; > 0 disables the button and shows a countdown. */
  cooldowns?: Partial<Record<FeedbackSignal, number>>
  disabled?: boolean
  /** Types currently being sent (each shows a spinner). */
  sending?: ReadonlyArray<FeedbackSignal | 'question'>
}>()

const emit = defineEmits<{
  send: [type: FeedbackSignal]
  ask: []
}>()

const { t } = useI18n()

function remaining(type: FeedbackSignal) {
  return props.cooldowns?.[type] ?? 0
}

/** Literal classes per colour (Tailwind only sees complete class names). */
const ICON_BG: Record<FeedbackType, string> = {
  too_fast: 'bg-error/15',
  too_slow: 'bg-info/15',
  need_example: 'bg-warning/15',
  question: 'bg-primary/15',
}
const TYPES: FeedbackType[] = [...FEEDBACK_SIGNALS, 'question']
const tile = 'flex min-h-32 flex-col items-center justify-center gap-2 rounded-xl text-base font-semibold ring-1 ring-inset ring-current/15 transition active:scale-[0.97] disabled:active:scale-100 sm:text-lg'
</script>

<template>
  <div
    class="grid grid-cols-2 gap-3"
    data-testid="feedback-buttons"
  >
    <template
      v-for="type in TYPES"
      :key="type"
    >
      <UButton
        v-if="type !== 'question'"
        :color="FEEDBACK_COLORS[type]"
        variant="soft"
        size="xl"
        :disabled="disabled || remaining(type) > 0"
        :loading="sending?.includes(type)"
        :class="tile"
        :data-testid="`feedback-${type}`"
        @click="emit('send', type)"
      >
        <span
          class="flex size-12 items-center justify-center rounded-full"
          :class="ICON_BG[type]"
        >
          <UIcon
            :name="FEEDBACK_ICONS[type]"
            class="size-7"
          />
        </span>
        <span>{{ t(`feedback.types.${type}`) }}</span>
        <span
          v-if="remaining(type) > 0"
          class="flex items-center gap-1 text-xs font-normal tabular-nums"
          data-testid="cooldown"
        >
          <UIcon
            name="i-lucide-timer"
            class="size-3.5"
          />
          {{ t('feedback.cooldown', { seconds: remaining(type) }) }}
        </span>
      </UButton>
      <UButton
        v-else
        :color="FEEDBACK_COLORS.question"
        variant="soft"
        size="xl"
        :disabled="disabled"
        :class="tile"
        data-testid="feedback-question"
        @click="emit('ask')"
      >
        <span
          class="flex size-12 items-center justify-center rounded-full"
          :class="ICON_BG.question"
        >
          <UIcon
            :name="FEEDBACK_ICONS.question"
            class="size-7"
          />
        </span>
        <span>{{ t('feedback.types.question') }}</span>
      </UButton>
    </template>
  </div>
</template>
