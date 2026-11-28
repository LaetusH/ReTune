<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import type { QuestionFormInput } from '#shared/schemas/feedback'
import { QUESTION_MAX, questionFormSchema } from '#shared/schemas/feedback'

const props = defineProps<{
  /** Sends the question; resolves true on success (the form is then cleared). */
  send: (text: string) => Promise<boolean>
  disabled?: boolean
}>()

const { t } = useI18n()
const validate = useFormValidation(questionFormSchema)
const state = reactive<QuestionFormInput>({ text: '' })
const submitting = ref(false)
const textarea = useTemplateRef<{ textareaRef?: HTMLTextAreaElement }>('textarea')

async function onSubmit(event: FormSubmitEvent<QuestionFormInput>) {
  submitting.value = true
  try {
    if (await props.send(event.data.text)) state.text = ''
  }
  finally {
    submitting.value = false
  }
}

defineExpose({ focus: () => textarea.value?.textareaRef?.focus() })
</script>

<template>
  <UForm
    :state="state"
    :validate="validate"
    :validate-on="[]"
    class="space-y-3"
    data-testid="question-form"
    @submit="onSubmit"
  >
    <UFormField
      name="text"
      :label="t('feedback.question.label')"
      :help="t('feedback.question.help', { count: state.text.length, max: QUESTION_MAX })"
    >
      <UTextarea
        ref="textarea"
        v-model="state.text"
        :placeholder="t('feedback.question.placeholder')"
        :maxlength="QUESTION_MAX"
        :rows="3"
        autoresize
        class="w-full"
        :disabled="disabled"
      />
    </UFormField>
    <UButton
      type="submit"
      icon="i-lucide-send"
      size="lg"
      block
      :loading="submitting"
      :disabled="disabled"
    >
      {{ t('feedback.question.submit') }}
    </UButton>
  </UForm>
</template>
