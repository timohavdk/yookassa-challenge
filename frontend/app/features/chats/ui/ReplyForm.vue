<script setup lang="ts">
import type { DialogMessageView, DialogView } from '~/shared/api/dialogs'
import { useQueryClient } from '@tanstack/vue-query'
import { ApiError } from '~/shared/api/client'
import { MESSAGE_EMPTY_MESSAGE, sendDialogMessage, sendMessageRequestSchema } from '~/shared/api/dialogs'
import { rememberReturnTo } from '~/shared/lib/navigation'
import { dialogKey, storeSummary } from '../model/dialog-cache'
import { useChatDraft } from '../model/draft'

const props = defineProps<{
  dialogId: string
  disabled: boolean
}>()

const route = useRoute()
const queryClient = useQueryClient()
const draft = useChatDraft(props.dialogId)
const pending = ref(false)
const error = ref('')

const sendDisabled = computed(() => props.disabled || pending.value || draft.value.trim().length === 0)

function patchMessages(update: (messages: DialogMessageView[]) => DialogMessageView[]) {
  queryClient.setQueryData<DialogView>(
    dialogKey(props.dialogId),
    current => current && {
      ...current,
      messages: update(current.messages),
    },
  )
}

async function submit() {
  error.value = ''
  if (props.disabled || pending.value)
    return
  const parsed = sendMessageRequestSchema.safeParse({ text: draft.value })
  if (!parsed.success) {
    error.value = parsed.error.issues[0]?.message ?? MESSAGE_EMPTY_MESSAGE
    return
  }
  const typed = draft.value
  const local: DialogMessageView = {
    id: `local-${Date.now()}`,
    direction: 'out',
    text: parsed.data.text,
    media: null,
    status: 'sending',
    failure: null,
    createdAt: new Date().toISOString(),
  }
  pending.value = true
  draft.value = ''
  patchMessages(messages => [...messages, local])
  try {
    const result = await sendDialogMessage(props.dialogId, parsed.data)
    const sent = new Set(result.messages.map(message => message.id))
    patchMessages(messages => [
      ...messages.filter(message => message.id !== local.id && !sent.has(message.id)),
      ...result.messages,
    ])
    storeSummary(queryClient, result.dialog)
  }
  catch (failure) {
    patchMessages(messages => messages.filter(message => message.id !== local.id))
    draft.value = typed
    if (failure instanceof ApiError && failure.status === 401) {
      rememberReturnTo(route.fullPath)
      await navigateTo('/auth/login')
      return
    }
    error.value = failure instanceof ApiError
      ? failure.message
      : 'Не удалось отправить сообщение'
  }
  finally {
    pending.value = false
  }
}

function onEnter(event: KeyboardEvent) {
  if (event.isComposing)
    return
  event.preventDefault()
  void submit()
}
</script>

<template>
  <form :class="$style.form" @submit.prevent="submit">
    <p v-if="error" :class="$style.error" role="alert">
      {{ error }}
    </p>
    <div :class="$style.row">
      <textarea
        v-model="draft"
        :class="$style.input"
        aria-label="Сообщение клиенту"
        placeholder="Ответ клиенту. Enter — отправить, Shift+Enter — новая строка"
        rows="2"
        :disabled="disabled"
        @keydown.enter.exact="onEnter"
      />
      <UButton type="submit" :disabled="sendDisabled">
        Отправить
      </UButton>
    </div>
  </form>
</template>

<style module>
.form {
  padding: 12px 16px;
  border-top: 1px solid rgb(10 37 64 / 10%);
}

.row {
  display: flex;
  gap: 10px;
  align-items: flex-end;
}

.input {
  flex: 1;
  min-height: 44px;
  max-height: 160px;
  padding: 8px 10px;
  color: var(--app-text);
  resize: vertical;
  background: var(--app-bg);
  border: 1px solid #7bb2ea;
  border-radius: 8px;
}

.input:hover {
  border-color: #bdd9f5;
}

.input:disabled {
  color: rgb(10 37 64 / 45%);
  background: #e4e9f1;
  border-color: #bdd9f5;
}

.error {
  margin: 0 0 8px;
  color: var(--app-error);
}
</style>
