<script setup lang="ts">
import { ignoredTermSchema } from '#shared/schemas/deck'
import { topics } from '#shared/types/realtime'

const props = defineProps<{ courseId: string }>()

const { t } = useI18n()
const apiError = useApiError()
const url = computed(() => `/api/courses/${props.courseId}/ignored-terms`)
const { data, refresh } = await useFetch<{ terms: string[] }>(url, { key: `ignored-terms-${props.courseId}` })
const terms = computed(() => data.value?.terms ?? [])

// Terms ignored from an issue (any deck) are pushed on the owner's decks topic.
const realtime = useRealtime()
realtime.on(topics.courseDecks(props.courseId), 'ignoredTerms.changed', (message) => {
  data.value = { terms: message.terms }
})
realtime.onReconnect(() => refresh())

const term = ref('')
const adding = ref(false)
const removing = ref<string | null>(null)
const valid = computed(() => ignoredTermSchema.safeParse({ term: term.value }).success)

async function add() {
  if (!valid.value) return
  adding.value = true
  try {
    data.value = await $fetch<{ terms: string[] }>(url.value, { method: 'POST', body: { term: term.value } })
    term.value = ''
  }
  catch (error) {
    apiError.notify(error)
  }
  finally {
    adding.value = false
  }
}

async function remove(value: string) {
  removing.value = value
  try {
    data.value = await $fetch<{ terms: string[] }>(url.value, { method: 'DELETE', query: { term: value } })
  }
  catch (error) {
    apiError.notify(error)
  }
  finally {
    removing.value = null
  }
}
</script>

<template>
  <section
    class="space-y-2 text-sm"
    data-testid="ignored-terms"
  >
    <div>
      <h3 class="font-medium">
        {{ t('slides.proofread.ignoredTerms.title') }}
      </h3>
      <p class="text-xs text-muted">
        {{ t('slides.proofread.ignoredTerms.description') }}
      </p>
    </div>
    <ul
      v-if="terms.length"
      class="flex flex-wrap gap-1"
    >
      <li
        v-for="value in terms"
        :key="value"
        data-testid="ignored-term"
      >
        <UBadge
          color="neutral"
          variant="soft"
          class="gap-0.5 pr-0.5"
        >
          {{ value }}
          <UTooltip :text="t('slides.proofread.ignoredTerms.remove', { term: value })">
            <UButton
              size="xs"
              color="neutral"
              variant="link"
              icon="i-lucide-x"
              class="p-0.5"
              :loading="removing === value"
              :aria-label="t('slides.proofread.ignoredTerms.remove', { term: value })"
              data-testid="ignored-term-remove"
              @click="remove(value)"
            />
          </UTooltip>
        </UBadge>
      </li>
    </ul>
    <form
      class="flex gap-2"
      @submit.prevent="add"
    >
      <UInput
        v-model="term"
        size="sm"
        maxlength="300"
        class="w-full max-w-xs"
        :placeholder="t('slides.proofread.ignoredTerms.placeholder')"
        :aria-label="t('slides.proofread.ignoredTerms.title')"
        data-testid="ignored-term-input"
      />
      <UButton
        type="submit"
        size="sm"
        variant="soft"
        icon="i-lucide-plus"
        :disabled="!valid"
        :loading="adding"
      >
        {{ t('slides.proofread.ignoredTerms.add') }}
      </UButton>
    </form>
  </section>
</template>
