<script setup lang="ts">
useHead({ title: 'Подключение ТГ бота' })
</script>

<template>
  <section>
    <h1 :class="$style.title">
      Подключение ТГ бота
    </h1>
    <p :class="$style.note">
      Будет в дальнейшем. Подключение Telegram-бота пока недоступно.
    </p>
  </section>
</template>

<style module>
.title {
  margin: 0 0 8px;
  font-size: 28px;
  color: var(--app-text);
}

.note {
  margin: 0;
  color: var(--app-text-muted);
}
</style>
