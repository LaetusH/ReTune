<script setup lang="ts">
import type { DeckInfo } from '#shared/types/domain'

const props = defineProps<{ deck: DeckInfo }>()
const emit = defineEmits<{ updated: [deck: DeckInfo] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const analysing = ref(false)

const topic = computed(() => props.deck.topic)

async function analyse() {
  analysing.value = true
  try {
    const updated = await $fetch<DeckInfo>(`/api/decks/${props.deck.id}/topic`, { method: 'POST' })
    if (updated.topic.status !== 'ready' && updated.topic.status !== 'no_text') {
      toast.add({ title: t(`slides.topic.status.${updated.topic.status}`), color: 'warning', icon: 'i-lucide-sparkles' })
    }
    emit('updated', updated)
  }
  catch (error) {
    apiError.notify(error)
  }
  finally {
    analysing.value = false
  }
}
</script>

<template>
  <div
    class="space-y-2 text-sm"
    data-testid="deck-topic"
    :data-status="topic.status"
  >
    <template v-if="topic.status === 'ready'">
      <p
        class="text-muted"
        data-testid="deck-topic-summary"
      >
        <!-- One line tall and aligned to its top: the icon stays centred on the first line of text. -->
        <span class="mr-1 inline-flex h-[1lh] items-center align-top">
          <UTooltip :text="t('slides.topic.label')">
            <UIcon
              name="i-lucide-sparkles"
              class="size-3.5 text-primary"
              :aria-label="t('slides.topic.label')"
            />
          </UTooltip>
        </span>
        {{ topic.summary }}
      </p>
      <ul
        v-if="topic.keywords.length"
        class="flex flex-wrap gap-1"
        :aria-label="t('slides.topic.keywords')"
      >
        <li
          v-for="keyword in topic.keywords"
          :key="keyword"
        >
          <UBadge
            color="neutral"
            variant="soft"
            size="sm"
          >
            {{ keyword }}
          </UBadge>
        </li>
      </ul>
    </template>
    <div
      v-if="topic.outdated && (topic.status === 'ready' || topic.status === 'no_text')"
      class="flex flex-wrap items-center gap-2 text-muted"
      data-testid="deck-topic-outdated"
    >
      <span>{{ t('slides.topic.outdated') }}</span>
      <UButton
        size="xs"
        variant="soft"
        icon="i-lucide-sparkles"
        :loading="analysing"
        data-testid="deck-topic-analyse"
        @click="analyse"
      >
        {{ t('slides.topic.reanalyse') }}
      </UButton>
    </div>
    <div
      v-if="topic.status !== 'ready'"
      class="flex flex-wrap items-center gap-2 text-muted"
    >
      <span>{{ t(`slides.topic.status.${topic.status}`) }}</span>
      <UButton
        v-if="topic.status === 'failed' || topic.status === 'disabled'"
        size="xs"
        variant="soft"
        icon="i-lucide-sparkles"
        :loading="analysing"
        data-testid="deck-topic-analyse"
        @click="analyse"
      >
        {{ topic.status === 'failed' ? t('slides.topic.retry') : t('slides.topic.analyse') }}
      </UButton>
    </div>
  </div>
</template>
