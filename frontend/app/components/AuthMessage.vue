<script setup lang="ts">
defineProps<{
  title: string
  lead?: string
}>()
</script>

<template>
  <div>
    <AuthHeading :title="title" :lead="lead" />
    <div :class="$style.body">
      <slot />
    </div>
  </div>
</template>

<style module>
.body {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
</style>
