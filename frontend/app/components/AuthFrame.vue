<script setup lang="ts">
defineProps<{
  title: string
  lead?: string
}>()

const emit = defineEmits<{ submit: [] }>()
</script>

<template>
  <div>
    <h1 :class="$style.title">
      {{ title }}
    </h1>
    <p v-if="lead" :class="$style.lead">
      {{ lead }}
    </p>
    <form novalidate :class="$style.form" @submit.prevent="emit('submit')">
      <slot />
    </form>
    <div v-if="$slots.footer" :class="$style.footer">
      <slot name="footer" />
    </div>
  </div>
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

.form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.footer {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-top: 16px;
  font-size: 14px;
}
</style>
