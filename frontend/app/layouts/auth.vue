<template>
  <div :class="$style.page">
    <div :class="$style.card">
      <slot />
    </div>
  </div>
</template>

<style module>
.page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 16px;
  background: var(--app-bg-muted);
}

.card {
  width: 100%;
  max-width: 420px;
  background: var(--app-bg);
  border: 1px solid rgba(10, 37, 64, 0.1);
  border-radius: 12px;
  padding: 28px 24px;
  box-shadow: 0 8px 24px rgba(10, 37, 64, 0.06);
}
</style>
