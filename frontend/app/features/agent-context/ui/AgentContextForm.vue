<script setup lang="ts">
import type { BusinessContextView, CatalogItemType, VatRate } from '#contracts'
import { useQuery } from '@tanstack/vue-query'
import { CATALOG_TEMPLATE_PATH, CONTEXT_READY_EVENT } from '#contracts'
import { fetchBusinessContext, previewCatalog, saveBusinessContext } from '~/shared/api/business-context'
import { API_BASE, ApiError } from '~/shared/api/client'
import { businessInfoSchema, catalogItemSchema, catalogRowErrors } from '~/shared/lib/catalog'
import { toFieldErrors } from '~/shared/lib/validation'

interface EditableRow {
  id: number
  line: number
  name: string
  description: string
  type: string
  price: string
  vatRate: string
  errors: string[]
}

const typeOptions: { value: CatalogItemType, label: string }[] = [
  { value: 'product', label: 'Товар' },
  { value: 'service', label: 'Услуга' },
]
const vatOptions: { value: VatRate, label: string }[] = [
  { value: 'none', label: 'Без НДС' },
  { value: '0', label: '0%' },
  { value: '5', label: '5%' },
  { value: '7', label: '7%' },
  { value: '10', label: '10%' },
  { value: '20', label: '20%' },
  { value: '22', label: '22%' },
]

const dirty = ref(false)
const hydrated = ref(false)
const name = ref('')
const description = ref('')
const items = ref<EditableRow[]>([])
const persistedCatalog = ref(false)
const fieldErrors = ref<Record<string, string>>({})
const draftErrors = ref<Record<string, string>>({})
const draft = reactive({
  name: '',
  description: '',
  type: 'service',
  price: '',
  vatRate: 'none',
})
const status = ref<'empty' | 'indexing' | 'ready'>('empty')
const formError = ref('')
const fileError = ref('')
const pending = ref(false)
const confirmOpen = ref(false)
const pendingFile = ref<File | null>(null)
let rowSeq = 0
let source: EventSource | null = null
let pollTimer: ReturnType<typeof setInterval> | undefined

const templateLink = computed(() => `${API_BASE}${CATALOG_TEMPLATE_PATH}`)
const saveDisabled = computed(() => pending.value || items.value.some(row => row.errors.length > 0))
const statusText = computed(() => {
  if (status.value === 'indexing')
    return 'Индексируется'
  if (status.value === 'ready')
    return 'Контекст агента готов'
  return ''
})

const { data } = useQuery({
  queryKey: ['business-context'],
  queryFn: fetchBusinessContext,
  staleTime: Infinity,
  refetchOnWindowFocus: false,
})

watch(data, (view) => {
  if (!view || hydrated.value)
    return
  hydrated.value = true
  if (!dirty.value)
    applyView(view)
}, { immediate: true })

function droppedCatalogError(message: string) {
  return message === 'Укажите единицу измерения'
}

function applyView(view: BusinessContextView) {
  name.value = view.name
  description.value = view.description
  items.value = view.catalog.map((item, index) => makeRow({
    line: index + 1,
    name: item.name,
    description: item.description,
    type: item.type,
    price: item.price,
    vatRate: item.vatRate,
    errors: [],
  }))
  status.value = view.status
  persistedCatalog.value = view.catalog.length > 0
  if (view.status === 'indexing')
    startWatch()
}

function makeRow(row: Omit<EditableRow, 'id'>): EditableRow {
  rowSeq += 1
  return { id: rowSeq, ...row }
}

function markDirty() {
  dirty.value = true
}

function revalidate(row: EditableRow) {
  row.errors = catalogRowErrors(row)
}

function addItem() {
  markDirty()
  const parsed = catalogItemSchema.safeParse({ ...draft })
  draftErrors.value = parsed.success
    ? {}
    : toFieldErrors(parsed.error)
  if (!parsed.success)
    return
  items.value.push(makeRow({
    line: items.value.length + 1,
    name: draft.name.trim(),
    description: draft.description.trim(),
    type: draft.type,
    price: draft.price.trim(),
    vatRate: draft.vatRate,
    errors: [],
  }))
  draft.name = ''
  draft.description = ''
  draft.price = ''
}

function removeItem(id: number) {
  markDirty()
  items.value = items.value.filter(row => row.id !== id)
}

function skipCatalog() {
  markDirty()
  items.value = []
  fileError.value = ''
}

function businessValid() {
  const parsed = businessInfoSchema.safeParse({
    name: name.value,
    description: description.value,
  })
  fieldErrors.value = parsed.success
    ? {}
    : toFieldErrors(parsed.error)
  return parsed.success
}

async function onFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file)
    return
  markDirty()
  if (items.value.length > 0 || persistedCatalog.value) {
    pendingFile.value = file
    confirmOpen.value = true
    return
  }
  await upload(file)
}

function cancelReplace() {
  confirmOpen.value = false
  pendingFile.value = null
}

async function confirmReplace() {
  const file = pendingFile.value
  confirmOpen.value = false
  pendingFile.value = null
  if (file)
    await upload(file)
}

async function upload(file: File) {
  fileError.value = ''
  try {
    const preview = await previewCatalog(file)
    items.value = preview.rows.map(row => makeRow({
      line: row.line,
      name: row.name,
      description: row.description,
      type: row.type,
      price: row.price,
      vatRate: row.vatRate,
      errors: row.errors.filter(message => !droppedCatalogError(message)),
    }))
  }
  catch (error) {
    fileError.value = error instanceof ApiError && error.message
      ? error.message
      : 'Файл не распознан'
  }
}

async function onSave() {
  markDirty()
  formError.value = ''
  if (!businessValid())
    return
  if (items.value.some(row => row.errors.length > 0))
    return
  pending.value = true
  try {
    const result = await saveBusinessContext({
      name: name.value.trim(),
      description: description.value.trim(),
      catalog: items.value.map(row => ({
        name: row.name.trim(),
        description: row.description.trim(),
        type: row.type === 'product'
          ? 'product'
          : 'service',
        price: row.price.trim(),
        vatRate: row.vatRate as VatRate,
      })),
    })
    status.value = result.status
    persistedCatalog.value = items.value.length > 0
    if (result.status === 'indexing')
      startWatch()
  }
  catch (error) {
    formError.value = error instanceof ApiError
      ? error.message
      : 'Не удалось сохранить контекст'
  }
  finally {
    pending.value = false
  }
}

function startWatch() {
  stopWatch()
  source = new EventSource(`${API_BASE}/business/context/events`, { withCredentials: true })
  source.addEventListener(CONTEXT_READY_EVENT, () => {
    status.value = 'ready'
    stopWatch()
  })
  pollTimer = setInterval(async () => {
    try {
      const view = await fetchBusinessContext()
      if (view.status === 'ready') {
        status.value = 'ready'
        stopWatch()
      }
    }
    catch {
      // Статус «готов» придёт событием, опрос только подстраховывает обрыв SSE.
    }
  }, 1000)
}

function stopWatch() {
  source?.close()
  source = null
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = undefined
  }
}

onBeforeUnmount(stopWatch)
</script>

<template>
  <section :class="$style.section">
    <h1 :class="$style.title">
      Настройки агента
    </h1>
    <p :class="$style.lead">
      Название и описание бизнеса. Каталог можно заполнить вручную или CSV.
    </p>
    <p v-if="statusText" :class="status === 'ready' ? $style.ok : $style.warn" role="status">
      {{ statusText }}
    </p>
    <p v-if="formError" :class="$style.error" role="alert">
      {{ formError }}
    </p>

    <form @submit.prevent="onSave" @input="markDirty">
      <div :class="$style.block">
        <h3 :class="$style.subtitle">
          О бизнесе
        </h3>
        <div :class="$style.grid">
          <label :class="$style.field">
            Название бизнеса
            <input v-model="name" :class="$style.input" name="businessName" autocomplete="organization">
            <span v-if="fieldErrors.name" :class="$style.error">{{ fieldErrors.name }}</span>
          </label>
          <label :class="$style.field">
            Описание бизнеса
            <textarea v-model="description" :class="$style.input" name="description" rows="3" />
          </label>
        </div>
      </div>

      <div :class="$style.block">
        <h3 :class="$style.subtitle">
          Каталог
        </h3>
        <p :class="$style.hint">
          Доставка заводится отдельной услугой. Варианты с разной ценой — отдельные позиции.
          Если пропустить каталог, агент предупредит, что он пуст, и позиции с ценами нужно ввести вручную.
        </p>

        <div :class="$style.grid">
          <label :class="$style.field">
            Название позиции
            <input v-model="draft.name" :class="$style.input" name="itemName">
            <span v-if="draftErrors.name" :class="$style.error">{{ draftErrors.name }}</span>
          </label>
          <label :class="$style.field">
            Описание позиции
            <input v-model="draft.description" :class="$style.input" name="itemDescription">
          </label>
          <label :class="$style.field">
            Тип
            <select v-model="draft.type" :class="$style.input" name="itemType">
              <option v-for="option in typeOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
            <span v-if="draftErrors.type" :class="$style.error">{{ draftErrors.type }}</span>
          </label>
          <label :class="$style.field">
            Цена
            <input v-model="draft.price" :class="$style.input" name="itemPrice" inputmode="decimal">
            <span v-if="draftErrors.price" :class="$style.error">{{ draftErrors.price }}</span>
          </label>
          <label :class="$style.field">
            Ставка НДС
            <select v-model="draft.vatRate" :class="$style.input" name="itemVat">
              <option v-for="option in vatOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
            <span v-if="draftErrors.vatRate" :class="$style.error">{{ draftErrors.vatRate }}</span>
          </label>
        </div>
        <div :class="$style.actions">
          <UButton type="button" @click="addItem">
            Добавить позицию
          </UButton>
          <UButton type="button" color="neutral" variant="outline" @click="skipCatalog">
            Пропустить
          </UButton>
        </div>

        <div :class="$style.file">
          <label>
            CSV-файл
            <input type="file" accept=".csv,text/csv" @change="onFile">
          </label>
          <a :href="templateLink">шаблон CSV</a>
        </div>
        <p v-if="fileError" :class="$style.error" role="alert">
          {{ fileError }}
        </p>

        <div :class="$style.scroll">
          <table v-if="items.length" :class="$style.table" aria-label="Каталог">
            <thead>
              <tr>
                <th>Название</th>
                <th>Описание</th>
                <th>Тип</th>
                <th>Цена</th>
                <th>НДС</th>
                <th />
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in items" :key="row.id" :data-invalid="row.errors.length ? 'true' : 'false'" :class="row.errors.length ? $style.invalid : undefined">
                <td>
                  <input v-model="row.name" :class="$style.input" :aria-label="`Название, строка ${row.line}`" @input="revalidate(row)">
                </td>
                <td>
                  <input v-model="row.description" :class="$style.input" :aria-label="`Описание, строка ${row.line}`" @input="revalidate(row)">
                </td>
                <td>
                  <select v-model="row.type" :class="$style.input" :aria-label="`Тип, строка ${row.line}`" @change="revalidate(row)">
                    <option v-if="row.type !== 'product' && row.type !== 'service'" :value="row.type">
                      {{ row.type || '—' }}
                    </option>
                    <option v-for="option in typeOptions" :key="option.value" :value="option.value">
                      {{ option.label }}
                    </option>
                  </select>
                </td>
                <td>
                  <input v-model="row.price" :class="$style.input" :aria-label="`Цена, строка ${row.line}`" @input="revalidate(row)">
                </td>
                <td>
                  <select v-model="row.vatRate" :class="$style.input" :aria-label="`НДС, строка ${row.line}`" @change="revalidate(row)">
                    <option v-if="!vatOptions.some(option => option.value === row.vatRate)" :value="row.vatRate">
                      {{ row.vatRate || '—' }}
                    </option>
                    <option v-for="option in vatOptions" :key="option.value" :value="option.value">
                      {{ option.label }}
                    </option>
                  </select>
                </td>
                <td>
                  <button type="button" :class="$style.linkish" @click="removeItem(row.id)">
                    Удалить
                  </button>
                  <p v-if="row.errors.length" :class="$style.error">
                    {{ row.errors.join('. ') }}
                  </p>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div :class="$style.actions">
          <UButton type="submit" :disabled="saveDisabled" :loading="pending">
            Сохранить
          </UButton>
        </div>
      </div>
    </form>

    <div v-if="confirmOpen" :class="$style.overlay">
      <div :class="$style.dialog" role="dialog" aria-modal="true" aria-labelledby="replace-title">
        <h2 id="replace-title" :class="$style.subtitle">
          Файл заменит текущий каталог
        </h2>
        <p :class="$style.hint">
          Новые строки заменят позиции, которые уже заполнены. Проверьте их перед сохранением.
        </p>
        <div :class="$style.actions">
          <UButton type="button" @click="confirmReplace">
            Заменить
          </UButton>
          <UButton type="button" color="neutral" variant="outline" @click="cancelReplace">
            Отмена
          </UButton>
        </div>
      </div>
    </div>
  </section>
</template>

<style module>
.section {
  margin-top: 0;
}

.title {
  margin: 0 0 8px;
  font-size: 28px;
  color: var(--app-text);
}

.subtitle {
  margin: 0 0 12px;
  font-size: 18px;
  color: var(--app-text);
}

.lead,
.hint {
  margin: 0 0 16px;
  color: var(--app-text-muted);
}

.block {
  margin-bottom: 24px;
}

.grid {
  display: grid;
  gap: 12px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  color: var(--app-text);
  font-size: 14px;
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

.actions,
.file {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  margin: 12px 0;
}

.file a {
  color: var(--app-link);
}

.table {
  width: 100%;
  border-collapse: collapse;
}

.table th,
.table td {
  padding: 8px;
  text-align: left;
  vertical-align: top;
  border-bottom: 1px solid rgb(10 37 64 / 10%);
}

.scroll {
  overflow-x: auto;
}

.invalid {
  background: rgb(240 0 0 / 8%);
  box-shadow: inset 0 0 0 1px var(--app-error);
}

.invalid .input {
  border-color: #f00000;
}

.error {
  margin: 6px 0 0;
  color: var(--app-error);
}

.warn {
  margin: 0 0 16px;
  color: #ff9500;
}

.ok {
  margin: 0 0 16px;
  color: var(--app-success);
}

.overlay {
  position: fixed;
  inset: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgb(10 37 64 / 30%);
}

.dialog {
  width: min(440px, 100%);
  padding: 20px;
  background: var(--app-bg);
  border-radius: 12px;
}

.linkish {
  padding: 0;
  color: var(--app-link);
  background: transparent;
  border: 0;
}
</style>
