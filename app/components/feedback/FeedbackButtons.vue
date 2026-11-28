<script setup lang="ts">
import type { FeedbackSignal } from '#shared/types/domain'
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
</script>

<template>
  <div
    class="grid grid-cols-2 gap-3"
    data-testid="feedback-buttons"
  >
    <UButton
      v-for="type in FEEDBACK_SIGNALS"
      :key="type"
      :color="FEEDBACK_COLORS[type]"
      variant="soft"
      size="xl"
      :disabled="disabled || remaining(type) > 0"
      :loading="sending?.includes(type)"
      class="flex min-h-28 flex-col items-center justify-center gap-2 text-lg font-semibold"
      :data-testid="`feedback-${type}`"
      @click="emit('send', type)"
    >
      <UIcon
        :name="FEEDBACK_ICONS[type]"
        class="size-8"
      />
      <span>{{ t(`feedback.types.${type}`) }}</span>
      <span
        v-if="remaining(type) > 0"
        class="text-sm font-normal"
        data-testid="cooldown"
      >{{ t('feedback.cooldown', { seconds: remaining(type) }) }}</span>
    </UButton>
    <UButton
      :color="FEEDBACK_COLORS.question"
      variant="soft"
      size="xl"
      :disabled="disabled"
      class="flex min-h-28 flex-col items-center justify-center gap-2 text-lg font-semibold"
      data-testid="feedback-question"
      @click="emit('ask')"
    >
      <UIcon
        :name="FEEDBACK_ICONS.question"
        class="size-8"
      />
      <span>{{ t('feedback.types.question') }}</span>
    </UButton>
  </div>
</template>
