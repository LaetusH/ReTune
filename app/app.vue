<script setup lang="ts">
const head = useLocaleHead({ dir: true, lang: true, seo: false })
const { t } = useI18n()

useHead({
  htmlAttrs: { lang: () => head.value.htmlAttrs?.lang },
  titleTemplate: title => (title ? `${title} · ${t('common.appName')}` : t('common.appName')),
})
</script>

<template>
  <UApp>
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
