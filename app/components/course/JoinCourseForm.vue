<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import type { JoinCourseInput } from '#shared/schemas/course'
import { joinCourseSchema } from '#shared/schemas/course'
import type { CourseSummary } from '#shared/types/domain'

const props = defineProps<{ initialCode?: string }>()
const emit = defineEmits<{ joined: [course: CourseSummary] }>()

const { t } = useI18n()
const apiError = useApiError()
const validate = useFormValidation(joinCourseSchema)
const state = reactive<JoinCourseInput>({ code: props.initialCode ?? '' })
const joining = ref(false)

async function onSubmit(event: FormSubmitEvent<JoinCourseInput>) {
  joining.value = true
  try {
    const course = await $fetch<CourseSummary>('/api/courses/join', { method: 'POST', body: event.data })
    state.code = ''
    emit('joined', course)
  }
  catch (error) {
    apiError.notify(error)
  }
  finally {
    joining.value = false
  }
}
</script>

<template>
  <UForm
    :state="state"
    :validate="validate"
    :validate-on="['blur']"
    class="flex flex-col gap-3 sm:flex-row sm:items-start"
    data-testid="join-course-form"
    @submit="onSubmit"
  >
    <UFormField
      name="code"
      class="flex-1"
    >
      <UInput
        v-model="state.code"
        :placeholder="t('course.join.placeholder')"
        :aria-label="t('course.join.label')"
        autocapitalize="characters"
        autocomplete="off"
        spellcheck="false"
        maxlength="7"
        size="lg"
        class="w-full font-mono uppercase tracking-widest"
      />
    </UFormField>
    <UButton
      type="submit"
      icon="i-lucide-log-in"
      size="lg"
      :loading="joining"
    >
      {{ t('course.join.submit') }}
    </UButton>
  </UForm>
</template>
