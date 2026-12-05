<script setup lang="ts">
import type { AppNavGroup } from '~/shared/lib/navigation'
import { useQuery } from '@tanstack/vue-query'
import { useYooKassaEvents } from '~/features/yookassa/model/useYooKassaEvents'
import { fetchYooKassa, YOOKASSA_DISCONNECTED_MESSAGE, YOOKASSA_QUERY_KEY } from '~/shared/api/yookassa'
import { appNav, isNavGroup } from '~/shared/lib/navigation'

const route = useRoute()
const { data: yookassa } = useQuery({
  queryKey: YOOKASSA_QUERY_KEY,
  queryFn: fetchYooKassa,
})
useYooKassaEvents()

function groupCurrent(item: AppNavGroup) {
  return item.children.some(child => child.to === route.path)
}
</script>

<template>
  <div :class="$style.shell">
    <aside :class="$style.sidebar">
      <p :class="$style.brand">
        Кабинет
      </p>
      <nav :class="$style.nav" aria-label="Разделы">
        <ul :class="$style.list">
          <li v-for="item in appNav" :key="item.label">
            <NuxtLink
              v-if="!isNavGroup(item)"
              :to="item.to"
              :class="$style.item"
            >
              <span>{{ item.label }}</span>
            </NuxtLink>
            <template v-else>
              <p :class="[$style.parent, groupCurrent(item) && $style['parent-current']]">
                {{ item.label }}
              </p>
              <ul :class="$style.sublist">
                <li v-for="child in item.children" :key="child.to">
                  <NuxtLink :to="child.to" :class="$style.item">
                    <span>{{ child.label }}</span>
                    <span v-if="child.later" :class="$style.badge">Скоро</span>
                  </NuxtLink>
                </li>
              </ul>
            </template>
          </li>
        </ul>
      </nav>
    </aside>
    <div :class="$style.body">
      <p v-if="yookassa?.status === 'disconnected'" role="alert" :class="$style.banner">
        {{ YOOKASSA_DISCONNECTED_MESSAGE }}
      </p>
      <header :class="$style.header">
        <UserMenu />
      </header>
      <main :class="[$style.main, route.meta.wide && $style.wide]">
        <slot />
      </main>
    </div>
  </div>
</template>

<style module>
.shell {
  display: flex;
  min-height: 100vh;
  background: var(--app-bg-muted);
}

.sidebar {
  display: flex;
  flex-shrink: 0;
  flex-direction: column;
  gap: 20px;
  width: 248px;
  padding: 20px 16px;
  background: var(--app-bg);
  border-right: 1px solid rgb(10 37 64 / 10%);
}

.brand {
  margin: 0;
  font-weight: 600;
  color: var(--app-text);
}

.nav {
  display: flex;
  flex-direction: column;
}

.list,
.sublist {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 0;
  margin: 0;
  list-style: none;
}

.sublist {
  gap: 2px;
  padding-left: 10px;
  margin: 2px 0 6px 14px;
  border-left: 2px solid rgb(10 37 64 / 10%);
}

.parent {
  margin: 0;
  padding: 10px 12px 4px;
  font-size: 14px;
  font-weight: 600;
  color: var(--app-text);
}

.parent-current {
  color: #0070f0;
}

.item {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 10px 12px;
  font-size: 14px;
  color: var(--app-text);
  text-decoration: none;
  border-radius: 8px;
}

.item:hover {
  background: rgb(10 37 64 / 4%);
}

.item:focus-visible {
  outline: 2px solid #175492;
  outline-offset: 2px;
}

.item:global(.router-link-exact-active) {
  font-weight: 600;
  color: #0070f0;
  background: #eff6ff;
}

.badge {
  margin-left: auto;
  padding: 2px 8px;
  font-size: 12px;
  color: #ff9500;
  background: #fff;
  border: 1px solid #ff9500;
  border-radius: 999px;
}

.body {
  flex: 1;
  min-width: 0;
}

.banner {
  margin: 0;
  padding: 12px 24px;
  color: #0a2540;
  background: #ff9500;
}

.header {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  min-height: 56px;
  padding: 12px 24px;
  background: var(--app-bg);
  border-bottom: 1px solid rgb(10 37 64 / 8%);
}

.main {
  width: min(760px, 100%);
  padding: 28px 20px 48px;
  margin: 0 auto;
}

.wide {
  width: 100%;
  padding-bottom: 20px;
}

@media (width <= 800px) {
  .shell {
    flex-direction: column;
  }

  .sidebar {
    width: 100%;
    border-right: 0;
    border-bottom: 1px solid rgb(10 37 64 / 10%);
  }
}
</style>
