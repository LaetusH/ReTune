<script setup lang="ts">
import type { DeckInfo } from '#shared/types/domain'

defineProps<{
  decks: DeckInfo[]
  /** Show a "Present" button per deck (presenter deck picker). */
  selectable?: boolean
  selectedId?: string | null
  /** Show delete and "upload corrected version" buttons. */
  deletable?: boolean
  /** Show the proofreading results (course page, before the lecture). */
  proofread?: boolean
}>()

const emit = defineEmits<{
  select: [deckId: string]
  deleted: [deckId: string]
  /** The topic analysis or proofreading was re-run, an issue ignored, or the file replaced. */
  updated: [deck: DeckInfo]
}>()

const { t } = useI18n()
const apiError = useApiError()
const deleting = ref<string | null>(null)
/** The deck whose delete is waiting for confirmation. */
const confirmDeck = ref<DeckInfo | null>(null)
const confirmOpen = computed({
  get: () => !!confirmDeck.value,
  set: (open: boolean) => {
    if (!open) confirmDeck.value = null
  },
})

async function remove(deck: DeckInfo) {
  deleting.value = deck.id
  try {
    await $fetch(`/api/decks/${deck.id}`, { method: 'DELETE' })
    confirmDeck.value = null
    emit('deleted', deck.id)
  }
  catch (error) {
    apiError.notify(error)
  }
  finally {
    deleting.value = null
  }
}
</script>

<template>
  <div data-testid="deck-list">
    <p
      v-if="!decks.length"
      class="py-2 text-center text-sm text-muted"
    >
      {{ t('slides.noDecks') }}
    </p>
    <ul
      v-else
      class="divide-y divide-default rounded-lg border border-default"
    >
      <li
        v-for="deck in decks"
        :key="deck.id"
        class="space-y-2 px-4 py-3 transition-colors"
        :class="{ 'bg-primary/5': selectedId === deck.id }"
        data-testid="deck"
      >
        <div class="flex items-center justify-between gap-3">
          <div class="flex min-w-0 items-center gap-3">
            <span class="flex size-9 shrink-0 items-center justify-center rounded-md bg-elevated text-muted">
              <UIcon
                name="i-lucide-file-text"
                class="size-5"
              />
            </span>
            <div class="min-w-0">
              <p class="truncate font-medium text-highlighted">
                {{ deck.title }}
              </p>
              <p class="text-xs text-muted">
                {{ t('slides.pages', { n: deck.pageCount }, deck.pageCount) }}
                · {{ t('slides.size', { size: $n(deck.sizeBytes / 1048576, 'decimal') }) }}
              </p>
            </div>
          </div>
          <div class="flex shrink-0 items-center gap-2">
            <UButton
              v-if="selectable"
              size="sm"
              :variant="selectedId === deck.id ? 'solid' : 'soft'"
              icon="i-lucide-presentation"
              :disabled="selectedId === deck.id"
              @click="emit('select', deck.id)"
            >
              {{ selectedId === deck.id ? t('slides.presenting') : t('slides.present') }}
            </UButton>
            <SlidesDeckReplace
              v-if="deletable && !deck.used"
              :deck="deck"
              compact
              @replaced="emit('updated', $event)"
            />
            <UTooltip
              v-if="deletable"
              :text="t('slides.deleteDeck')"
            >
              <UButton
                size="sm"
                color="error"
                variant="ghost"
                icon="i-lucide-trash-2"
                :loading="deleting === deck.id"
                :aria-label="t('slides.deleteDeck')"
                data-testid="deck-delete"
                @click="confirmDeck = deck"
              />
            </UTooltip>
          </div>
        </div>
        <SlidesDeckTopic
          class="sm:pl-12"
          :deck="deck"
          @updated="emit('updated', $event)"
        />
        <SlidesDeckProofread
          v-if="proofread"
          class="sm:pl-12"
          :deck="deck"
          @updated="emit('updated', $event)"
        />
      </li>
    </ul>

    <UModal
      v-model:open="confirmOpen"
      :title="t('slides.deleteConfirmTitle')"
      :description="t('slides.deleteConfirmText', { title: confirmDeck?.title ?? '' })"
    >
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            color="neutral"
            variant="ghost"
            @click="confirmOpen = false"
          >
            {{ t('common.cancel') }}
          </UButton>
          <UButton
            color="error"
            icon="i-lucide-trash-2"
            :loading="!!confirmDeck && deleting === confirmDeck.id"
            data-testid="confirm-delete-deck"
            @click="confirmDeck && remove(confirmDeck)"
          >
            {{ t('common.delete') }}
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
