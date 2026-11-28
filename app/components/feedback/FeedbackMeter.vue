<script setup lang="ts">
import type { FeedbackAggregate } from '#shared/utils/feedbackAggregate'

const props = defineProps<{ aggregate: FeedbackAggregate }>()

const { t } = useI18n()

/** Marker position on the balance bar: 0 % = all "too slow", 100 % = all "too fast". */
const marker = computed(() => `${50 + props.aggregate.balance * 50}%`)
const hasPace = computed(() => props.aggregate.counts.too_fast + props.aggregate.counts.too_slow > 0)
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

    <div class="flex items-center justify-between rounded-lg bg-warning/10 px-3 py-2">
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
