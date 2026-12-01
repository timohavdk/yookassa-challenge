<script setup lang="ts">
import { useLocalStorage } from '@vueuse/core'
import { DRAFT_CHATS_KEY } from '~/shared/lib/navigation'

useHead({ title: 'Диалоги' })

const draft = useLocalStorage(DRAFT_CHATS_KEY, '', {
  writeDefaults: false,
  serializer: {
    read: value => value,
    write: value => value,
  },
})
</script>

<template>
  <section>
    <h1 :class="$style.title">
      Диалоги
    </h1>
    <p :class="$style.empty">
      Нет диалогов
    </p>
    <UFormField label="Черновик сообщения" :class="$style.field">
      <UTextarea
        v-model="draft"
        name="draft"
        :rows="4"
        class="w-full"
        placeholder="Напишите сообщение клиенту"
      />
    </UFormField>
  </section>
</template>

<style module>
.title {
  margin: 0 0 8px;
  font-size: 28px;
  color: var(--app-text);
}

.empty {
  margin: 0 0 20px;
  color: var(--app-text-muted);
}

.field {
  display: block;
}
</style>
