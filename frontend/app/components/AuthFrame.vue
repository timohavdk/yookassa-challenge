<script setup lang="ts">
defineProps<{
  title: string
  lead?: string
}>()

const emit = defineEmits<{ submit: [] }>()
</script>

<template>
  <div>
    <AuthHeading :title="title" :lead="lead" />
    <form novalidate :class="$style.form" @submit.prevent="emit('submit')">
      <slot />
    </form>
    <div v-if="$slots.footer" :class="$style.footer">
      <slot name="footer" />
    </div>
  </div>
</template>

<style module>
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
