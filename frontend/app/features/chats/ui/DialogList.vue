<script setup lang="ts">
import type { DialogSummary } from '~/shared/api/dialogs'
import { clientTitle, formatMessageTime, messagePreview } from '../model/format'

defineProps<{
  dialogs: DialogSummary[]
  openId: string | null
}>()
</script>

<template>
  <nav aria-label="Диалоги">
    <ul :class="$style.list">
      <li v-for="dialog in dialogs" :key="dialog.id">
        <NuxtLink
          :to="{ path: '/chats', query: { dialog: dialog.id } }"
          :class="[$style.item, dialog.id === openId && $style.current]"
          :aria-current="dialog.id === openId ? 'page' : undefined"
        >
          <span :class="[$style.name, dialog.unreadCount > 0 && $style.unread]">{{ clientTitle(dialog) }}</span>
          <span :class="$style.time">{{ formatMessageTime(dialog.lastMessageAt) }}</span>
          <span :class="$style.preview">{{ messagePreview(dialog.lastMessage) }}</span>
          <span
            v-if="dialog.unreadCount > 0"
            :class="$style.badge"
            :aria-label="`Непрочитанных: ${dialog.unreadCount}`"
          >{{ dialog.unreadCount }}</span>
        </NuxtLink>
      </li>
    </ul>
  </nav>
</template>

<style module>
.list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 0;
  margin: 0;
  list-style: none;
}

.item {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 2px 8px;
  align-items: center;
  padding: 10px 12px;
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

.current {
  background: #eff6ff;
}

.name {
  overflow: hidden;
  font-size: 14px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.unread {
  font-weight: 600;
}

.time {
  font-size: 12px;
  color: var(--app-text-muted);
}

.preview {
  overflow: hidden;
  font-size: 13px;
  color: var(--app-text-muted);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.badge {
  min-width: 20px;
  padding: 0 6px;
  font-size: 12px;
  font-weight: 600;
  line-height: 20px;
  color: #fff;
  text-align: center;
  background: var(--app-primary);
  border-radius: 999px;
}
</style>
