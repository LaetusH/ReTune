<script setup lang="ts">
import type { FeedbackAggregate } from '#shared/utils/feedbackAggregate'

const props = defineProps<{ aggregate: FeedbackAggregate }>()

const { t } = useI18n()

/** Marker position on the balance bar: 0 % = all "too slow", 100 % = all "too fast". */
const marker = computed(() => `${50 + props.aggregate.balance * 50}%`)
const hasPace = computed(() => props.aggregate.counts.too_fast + props.aggregate.counts.too_slow > 0)
const examples = computed(() => props.aggregate.examples)
/** "4 students in the last 2 minutes", plus the number of requests when some asked more than once. */
const exampleWindow = computed(() => {
  const students = props.aggregate.counts.need_example
  const requests = examples.value.recentRequests
  const text = t('feedback.meter.exampleStudents', { n: students }, students)
  return requests > students ? `${text} (${t('feedback.meter.exampleRequests', { n: requests }, requests)})` : text
})
</script>

<template>
  <div
    class="space-y-4"
    data-testid="feedback-meter"
  >
    <div>
      <div class="mb-1 flex items-center justify-between text-sm font-medium">
        <span class="flex items-center gap-1 text-info">
          <UIcon :name="FEEDBACK_ICONS.too_slow" />
          {{ t('feedback.types.too_slow') }}
          <span
            class="tabular-nums"
            data-testid="count-too_slow"
          >{{ $n(aggregate.counts.too_slow, 'integer') }}</span>
        </span>
        <span class="flex items-center gap-1 text-error">
          <span
            class="tabular-nums"
            data-testid="count-too_fast"
          >{{ $n(aggregate.counts.too_fast, 'integer') }}</span>
          {{ t('feedback.types.too_fast') }}
          <UIcon :name="FEEDBACK_ICONS.too_fast" />
        </span>
      </div>
      <div
        class="relative h-4 rounded-full bg-gradient-to-r from-info/40 via-success/30 to-error/40"
        role="meter"
        :aria-label="t('feedback.meter.pace')"
        aria-valuemin="-1"
        aria-valuemax="1"
        :aria-valuenow="aggregate.balance"
      >
        <div
          v-if="hasPace"
          class="absolute top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-default bg-inverted shadow transition-[left] duration-500"
          :style="{ left: marker }"
        />
        <div class="absolute inset-y-0 left-1/2 w-px bg-inverted/40" />
      </div>
      <p class="mt-1 text-center text-xs text-muted">
        {{ hasPace ? t('feedback.meter.window') : t('feedback.meter.noPace') }}
      </p>
    </div>

    <div
      class="rounded-lg bg-warning/10 px-3 py-2"
      data-testid="example-summary"
    >
      <div class="flex items-center justify-between">
        <span class="flex items-center gap-2 font-medium text-warning">
          <UIcon
            :name="FEEDBACK_ICONS.need_example"
            class="size-5"
          />
          {{ t('feedback.types.need_example') }}
        </span>
        <span
          class="text-2xl font-bold tabular-nums"
          data-testid="count-need_example"
        >{{ $n(aggregate.counts.need_example, 'integer') }}</span>
      </div>
      <p
        class="text-xs text-muted"
        data-testid="example-window"
      >
        {{ exampleWindow }}
      </p>
      <ul
        v-if="aggregate.counts.need_example"
        class="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs"
        data-testid="example-breakdown"
      >
        <li
          v-if="examples.lecturer"
          class="font-semibold text-warning"
          data-testid="example-breakdown-lecturer"
        >
          {{ t('feedback.meter.exampleLecturer', { n: examples.lecturer }) }}
        </li>
        <li
          v-if="examples.ai"
          data-testid="example-breakdown-ai"
        >
          {{ t('feedback.meter.exampleAi', { n: examples.ai }) }}
        </li>
        <li
          v-if="examples.pending"
          class="text-muted"
          data-testid="example-breakdown-pending"
        >
          {{ t('feedback.meter.examplePending', { n: examples.pending }) }}
        </li>
      </ul>
      <p
        class="mt-1 text-xs text-muted"
        data-testid="example-total"
      >
        {{ t('feedback.meter.exampleTotal', { n: examples.total }, examples.total) }}
      </p>
    </div>

    <p
      class="text-sm text-muted"
      data-testid="active-students"
    >
      <template v-if="aggregate.enrolled !== null">
        {{ t('feedback.meter.activeOfEnrolled', { active: aggregate.activeStudents, enrolled: aggregate.enrolled }) }}
      </template>
      <template v-else>
        {{ t('feedback.meter.active', { n: aggregate.activeStudents }, aggregate.activeStudents) }}
      </template>
    </p>
  </div>
</template>
