<script setup lang="ts">
import type { FeedbackExample } from '#shared/types/domain'

/** Student: the answer to "Need an example". `example` null = no lookup (example limit reached). */
defineProps<{ example: FeedbackExample | null }>()
const emit = defineEmits<{ dismiss: [] }>()
const { t } = useI18n()
</script>

<template>
  <UCard
    data-testid="example-card"
    :data-status="example?.status ?? 'limited'"
    aria-live="polite"
  >
    <div class="flex items-start gap-3">
      <UIcon
        :name="example?.status === 'pending' ? 'i-lucide-loader-circle' : FEEDBACK_ICONS.need_example"
        class="mt-0.5 size-6 shrink-0 text-warning"
        :class="{ 'animate-spin': example?.status === 'pending' }"
      />
      <div class="min-w-0 flex-1 space-y-2">
        <template v-if="example?.status === 'pending'">
          <p class="font-semibold">
            {{ t('feedback.example.lookingTitle') }}
          </p>
          <p class="text-sm text-muted">
            {{ t('feedback.example.lookingText') }}
          </p>
        </template>

        <template v-else-if="example?.status === 'ready' && example.text && example.source">
          <UBadge
            color="warning"
            variant="subtle"
            icon="i-lucide-sparkles"
          >
            {{ t('feedback.example.aiGenerated') }}
          </UBadge>
          <!-- Model output: always plain text, never HTML. -->
          <h3
            v-if="example.title"
            class="break-words font-semibold"
            data-testid="example-title"
          >
            {{ example.title }}
          </h3>
          <p
            v-if="example.concept"
            class="text-sm text-muted"
            data-testid="example-concept"
          >
            {{ t('feedback.example.concept', { concept: example.concept }) }}
          </p>
          <p
            class="whitespace-pre-wrap break-words"
            data-testid="example-text"
          >
            {{ example.text }}
          </p>
          <FeedbackExampleSource :source="example.source" />
          <p class="text-xs text-muted">
            {{ t('feedback.example.disclaimer') }}
          </p>
        </template>

        <template v-else-if="example?.status === 'escalated'">
          <UAlert
            v-if="example.reason"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="t(`feedback.example.reasons.${example.reason}`)"
            data-testid="example-error"
          />
          <p class="font-semibold">
            {{ t('feedback.example.passedOn') }}
          </p>
          <p
            v-if="!example.reason"
            class="text-sm text-muted"
          >
            {{ t('feedback.example.passedOnText') }}
          </p>
        </template>

        <p
          v-else
          class="text-sm text-muted"
        >
          {{ t('feedback.example.limited') }}
        </p>
      </div>
      <UButton
        color="neutral"
        variant="ghost"
        size="sm"
        icon="i-lucide-x"
        :aria-label="t('feedback.example.dismiss')"
        data-testid="example-dismiss"
        @click="emit('dismiss')"
      />
    </div>
  </UCard>
</template>
