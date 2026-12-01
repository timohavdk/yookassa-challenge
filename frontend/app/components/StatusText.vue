<script setup lang="ts">
defineProps<{
  message?: string
  tone?: 'error' | 'success'
}>()
</script>

<template>
  <p
    v-if="message"
    :role="tone === 'success' ? 'status' : 'alert'"
    :class="tone === 'success' ? $style.success : $style.error"
  >
    {{ message }}
  </p>
</template>

<style module>
.error,
.success {
  margin: 0;
  font-size: 14px;
  line-height: 1.4;
}

.error {
  color: var(--app-error);
}

.success {
  color: var(--app-success);
}
</style>
