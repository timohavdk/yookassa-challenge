<script setup lang="ts">
import { useChatDraft } from '~/features/chats/model/draft'

useHead({ title: 'Диалоги' })

const draft = useChatDraft()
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
