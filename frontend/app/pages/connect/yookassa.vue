<script setup lang="ts">
useHead({ title: 'Подключение Юкасса' })
</script>

<template>
  <section>
    <h1 :class="$style.title">
      Подключение Юкасса
    </h1>
    <p :class="$style.note">
      Будет в дальнейшем. Подключение ЮKassa пока недоступно.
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
