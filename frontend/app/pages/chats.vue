<script setup lang="ts">
useHead({ title: 'Чаты' })
</script>

<template>
  <section>
    <h1 :class="$style.title">
      Чаты
    </h1>
    <p :class="$style.note">
      Будет в дальнейшем. Раздел чатов появится позже.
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
