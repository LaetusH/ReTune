<script setup lang="ts">
import type { ShownExample } from '~/composables/useExampleRequest'

/**
 * Student: the examples shown for one slide, newest first (earlier ones stay visible), and a
 * deliberate "Request another example" for when they did not help.
 */
const props = defineProps<{
  examples: ShownExample[]
  /** Seconds until "Need an example" can be sent again. */
  cooldown: number
  /** A request is being sent. */
  sending: boolean
  /** Event id whose "Ask my lecturer" is being sent. */
  askingLecturer?: string | null
}>()
const emit = defineEmits<{ another: [], dismiss: [eventId: string], askLecturer: [eventId: string] }>()
const { t } = useI18n()

const looking = computed(() => props.examples.some(e => e.example?.status === 'pending'))
/** One request to the lecturer per slide is enough. */
const askedLecturer = computed(() => props.examples.some(e => e.example?.lecturerRequestedAt))
</script>

<template>
  <div
    class="space-y-3"
    data-testid="example-list"
  >
    <FeedbackExampleCard
      v-for="entry in examples"
      :key="entry.eventId"
      :example="entry.example"
      :earlier="entry.earlier"
      :can-ask-lecturer="!askedLecturer"
      :asking-lecturer="askingLecturer === entry.eventId"
      @dismiss="emit('dismiss', entry.eventId)"
      @ask-lecturer="emit('askLecturer', entry.eventId)"
    />
    <div
      v-if="!looking"
      class="flex justify-end"
    >
      <UButton
        color="warning"
        variant="soft"
        icon="i-lucide-refresh-cw"
        :loading="sending"
        :disabled="cooldown > 0"
        data-testid="example-another"
        @click="emit('another')"
      >
        {{ cooldown > 0 ? t('feedback.example.anotherIn', { seconds: cooldown }) : t('feedback.example.another') }}
      </UButton>
    </div>
  </div>
</template>
