<script setup lang="ts">
import type { BotView, VerifyBotResponse } from '~/shared/api/bot'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import {
  BOT_QUERY_KEY,
  connectBot,
  connectBotRequestSchema,
  disconnectBot,
  fetchBot,
  verifyBot,
  verifyBotRequestSchema,
} from '~/shared/api/bot'
import { ApiError } from '~/shared/api/client'

const queryClient = useQueryClient()
const token = ref('')
const greeting = ref('')
const greetingTouched = ref(false)
const verified = ref<VerifyBotResponse | null>(null)
const pending = ref(false)
const formError = ref('')
const showInstructionLink = ref(false)

const { data, isPending, isError } = useQuery({
  queryKey: BOT_QUERY_KEY,
  queryFn: fetchBot,
})

watch(data, (view) => {
  if (!view || greetingTouched.value || view.greeting === '')
    return
  greeting.value = view.greeting
}, { immediate: true })

watch(token, () => {
  verified.value = null
})

const verifyDisabled = computed(() => pending.value || token.value.trim().length === 0)
const connectDisabled = computed(() => pending.value || greeting.value.trim().length === 0 || !verified.value)
const linkText = computed(() => data.value?.username
  ? `t.me/${data.value.username}`
  : '')

function publish(view: BotView) {
  queryClient.setQueryData(BOT_QUERY_KEY, view)
  void queryClient.invalidateQueries({
    queryKey: ['onboarding-status'],
  })
}

function fail(error: unknown) {
  formError.value = error instanceof ApiError
    ? error.message
    : 'Не удалось выполнить запрос'
  showInstructionLink.value = error instanceof ApiError && error.code === 'invalid_token'
}

async function onVerify() {
  formError.value = ''
  showInstructionLink.value = false
  const parsed = verifyBotRequestSchema.safeParse({ token: token.value })
  if (!parsed.success) {
    formError.value = parsed.error.issues[0]?.message ?? 'Вставьте токен бота'
    return
  }
  pending.value = true
  try {
    verified.value = await verifyBot(parsed.data)
  }
  catch (error) {
    verified.value = null
    fail(error)
  }
  finally {
    pending.value = false
  }
}

async function onConnect() {
  formError.value = ''
  showInstructionLink.value = false
  const parsed = connectBotRequestSchema.safeParse({
    token: token.value,
    greeting: greeting.value,
  })
  if (!parsed.success) {
    formError.value = parsed.error.issues[0]?.message ?? 'Напишите приветствие'
    return
  }
  pending.value = true
  try {
    const view = await connectBot(parsed.data)
    token.value = ''
    verified.value = null
    publish(view)
  }
  catch (error) {
    fail(error)
  }
  finally {
    pending.value = false
  }
}

async function onDisconnect() {
  formError.value = ''
  pending.value = true
  try {
    publish(await disconnectBot())
    token.value = ''
    verified.value = null
  }
  catch (error) {
    fail(error)
  }
  finally {
    pending.value = false
  }
}
</script>

<template>
  <section>
    <h1 :class="$style.title">
      Чат-бот
    </h1>

    <p v-if="isPending" :class="$style.lead">
      Загрузка…
    </p>
    <p v-else-if="isError" :class="$style.error" role="alert">
      Не удалось загрузить бота
    </p>

    <template v-else-if="data?.status === 'connected'">
      <p :class="$style.ok" role="status">
        Бот подключён
      </p>
      <p :class="$style.lead">
        {{ data.name }} (@{{ data.username }})
      </p>
      <p :class="$style.lead">
        Ссылка для клиентов:
        <a :href="data.link" target="_blank" rel="noopener noreferrer">{{ linkText }}</a>
      </p>
      <p :class="$style.lead">
        Токен: {{ data.tokenMask }}. Полный токен не показывается.
      </p>
      <p :class="$style.lead">
        Приветствие на /start: {{ data.greeting }}
      </p>
      <p :class="$style.note">
        Отключение удаляет webhook. История диалогов сохранится.
      </p>
      <UButton type="button" color="neutral" variant="outline" :disabled="pending" @click="onDisconnect">
        Отключить бота
      </UButton>
    </template>

    <template v-else>
      <p v-if="data?.status === 'disconnected'" :class="$style.note" role="status">
        Бот отключён. История диалогов сохранена. Снова можно подключить только @{{ data.username }}: заменить бота на другого нельзя.
      </p>
      <section id="instruction" :class="$style.block">
        <h2 :class="$style.subtitle">
          Как получить токен
        </h2>
        <ol :class="$style.steps">
          <li>
            Откройте
            <a href="https://t.me/BotFather" target="_blank" rel="noopener noreferrer">@BotFather</a>
            в Telegram.
          </li>
          <li>
            Отправьте команду <code>/newbot</code>.
          </li>
          <li>Укажите имя и username бота, который заканчивается на <code>bot</code>.</li>
          <li>Скопируйте токен, который пришлёт BotFather.</li>
          <li>Вставьте токен ниже и нажмите «Проверить».</li>
        </ol>
      </section>

      <p v-if="formError" :class="$style.error" role="alert">
        {{ formError }}
        <a v-if="showInstructionLink" href="#instruction">инструкция</a>
      </p>

      <form :class="$style.block" @submit.prevent="onVerify">
        <label :class="$style.field">
          Токен бота
          <input
            v-model="token"
            :class="$style.input"
            name="botToken"
            autocomplete="off"
            spellcheck="false"
          >
        </label>
        <UButton type="submit" :disabled="verifyDisabled">
          Проверить
        </UButton>
      </form>

      <form v-if="verified" :class="$style.block" @submit.prevent="onConnect">
        <p :class="$style.ok" role="status">
          {{ verified.name }} (@{{ verified.username }})
        </p>
        <label :class="$style.field">
          Приветствие на /start
          <textarea
            v-model="greeting"
            :class="$style.input"
            name="greeting"
            rows="3"
            @input="greetingTouched = true"
          />
        </label>
        <div :class="$style.actions">
          <p id="webhook-warning" :class="$style.warning">
            Если бот раньше был подключён к другому сервису, после подключения тот сервис перестанет получать сообщения.
          </p>
          <UButton type="submit" aria-describedby="webhook-warning" :disabled="connectDisabled">
            Подключить
          </UButton>
        </div>
      </form>
    </template>

    <p v-if="formError && data?.status === 'connected'" :class="$style.error" role="alert">
      {{ formError }}
    </p>
  </section>
</template>

<style module>
.title {
  margin: 0 0 8px;
  font-size: 28px;
  color: var(--app-text);
}

.subtitle {
  margin: 0 0 8px;
  font-size: 18px;
  color: var(--app-text);
}

.lead,
.note,
.steps {
  margin: 0 0 16px;
  color: var(--app-text-muted);
}

.steps {
  padding-left: 20px;
}

.block {
  margin-bottom: 24px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 12px;
  font-size: 14px;
  color: var(--app-text);
}

.input {
  width: 100%;
  padding: 8px 10px;
  color: var(--app-text);
  background: var(--app-bg);
  border: 1px solid #7bb2ea;
  border-radius: 8px;
}

.input:hover {
  border-color: #bdd9f5;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
}

.warning {
  margin: 0;
  color: #ff9500;
}

.ok {
  margin: 0 0 12px;
  color: #009973;
}

.error {
  margin: 0 0 12px;
  color: var(--app-error);
}

.error a,
.lead a,
.steps a {
  color: var(--app-link);
}
</style>
