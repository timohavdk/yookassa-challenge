<template>
  <div :class="$style.shell">
    <header :class="$style.header">
      <p :class="$style.brand">
        Кабинет
      </p>
      <UserMenu />
    </header>
    <main :class="$style.main">
      <slot />
    </main>
  </div>
</template>

<style module>
.shell {
  min-height: 100vh;
  background: var(--app-bg-muted);
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 24px;
  background: var(--app-bg);
  border-bottom: 1px solid rgba(10, 37, 64, 0.08);
}

.brand {
  margin: 0;
  font-weight: 600;
  color: var(--app-text);
}

.main {
  width: min(760px, 100%);
  margin: 0 auto;
  padding: 28px 20px 48px;
}
</style>
