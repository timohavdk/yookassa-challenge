<script setup lang="ts">
import { useQueryClient } from '@tanstack/vue-query'
import { useSessionStore } from '~/entities/session'
import { logout } from '~/shared/api/auth'
import { ApiError } from '~/shared/api/client'
import { clearReturnTo } from '~/shared/lib/navigation'

const session = useSessionStore()
const queryClient = useQueryClient()
const pending = ref(false)
const errorMessage = ref('')

async function onLogout() {
  pending.value = true
  errorMessage.value = ''
  try {
    await logout()
    session.setUser(null)
    clearReturnTo()
    queryClient.clear()
    await navigateTo('/auth/login')
  }
  catch (error) {
    errorMessage.value = error instanceof ApiError
      ? error.message
      : 'Не удалось выйти'
  }
  finally {
    pending.value = false
  }
}
</script>

<template>
  <div v-if="session.user" :class="$style.menu">
    <span :class="$style.email">{{ session.user.email }}</span>
    <UButton
      color="neutral"
      variant="ghost"
      :loading="pending"
      @click="onLogout"
    >
      Выйти
    </UButton>
    <StatusText :message="errorMessage" />
  </div>
</template>

<style module>
.menu {
  display: flex;
  align-items: center;
  gap: 12px;
}

.email {
  color: var(--app-text-muted);
  font-size: 14px;
}
</style>
