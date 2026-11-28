<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import type { CreateCourseInput } from '#shared/schemas/course'
import { createCourseSchema } from '#shared/schemas/course'
import type { CourseSummary } from '#shared/types/domain'

const emit = defineEmits<{ created: [course: CourseSummary] }>()

const { t } = useI18n()
const apiError = useApiError()
const validate = useFormValidation(createCourseSchema)
const state = reactive<CreateCourseInput>({ title: '' })
const saving = ref(false)

async function onSubmit(event: FormSubmitEvent<CreateCourseInput>) {
  saving.value = true
  try {
    const course = await $fetch<CourseSummary>('/api/courses', { method: 'POST', body: event.data })
    state.title = ''
    emit('created', course)
  }
  catch (error) {
    apiError.notify(error)
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <UForm
    :state="state"
    :validate="validate"
    :validate-on="['blur']"
    class="flex flex-col gap-3 sm:flex-row sm:items-start"
    data-testid="create-course-form"
    @submit="onSubmit"
  >
    <UFormField
      name="title"
      class="flex-1"
    >
      <UInput
        v-model="state.title"
        :placeholder="t('course.create.placeholder')"
        :aria-label="t('course.create.label')"
        size="lg"
        class="w-full"
      />
    </UFormField>
    <UButton
      type="submit"
      icon="i-lucide-plus"
      size="lg"
      :loading="saving"
    >
      {{ t('course.create.submit') }}
    </UButton>
  </UForm>
</template>
