<script setup lang="ts">
defineProps<{
  title: string
  lead?: string
}>()
</script>

<template>
  <h1 :class="$style.title">
    {{ title }}
  </h1>
  <p v-if="lead" :class="$style.lead">
    {{ lead }}
  </p>
</template>

<style module>
.title {
  margin: 0 0 8px;
  font-size: 24px;
  line-height: 1.25;
  color: var(--app-text);
}

.lead {
  margin: 0 0 16px;
  color: var(--app-text-muted);
  font-size: 14px;
  line-height: 1.5;
}
</style>
