<script setup lang="ts">
defineProps<{ to: string }>()
</script>

<template>
  <NuxtLink :to="to" :class="$style.link">
    <slot />
  </NuxtLink>
</template>

<style module>
.link {
  color: var(--app-link);
  text-underline-offset: 2px;
}

.link:hover {
  text-decoration: underline;
}
</style>
