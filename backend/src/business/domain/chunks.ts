import { CatalogItemInput } from '../contract';

interface ChunkItem extends CatalogItemInput {
  id: string;
}

export interface ContextChunkDraft {
  key: string;
  text: string;
}

/**
 * Тексты чанков совпадают по смыслу с agent/context.py: профиль бизнеса и каждая позиция.
 * Ключ позиции — её порядковый номер в версии. Если текст ключа не изменился,
 * индексация копирует прежний вектор и не считает эмбеддинг заново.
 */
export function buildContextChunks(input: {
  name: string;
  description: string;
  catalog: ChunkItem[];
}): ContextChunkDraft[] {
  const profile = [`Бизнес: ${input.name}`, `Описание: ${input.description}`].join('. ');
  const items = input.catalog.map((item, index) => ({
    key: `item:${index}`,
    text: catalogItemText(item),
  }));
  return [{ key: 'profile', text: profile }, ...items];
}

function catalogItemText(item: ChunkItem): string {
  const kind = item.type === 'product' ? 'товар' : 'услуга';
  const vat = item.vatRate === 'none' ? 'без НДС' : `${item.vatRate}%`;
  return `Позиция: ${item.name}. ID: ${item.id}. ${item.description}. Тип: ${kind}. Цена: ${item.price}. НДС: ${vat}.`;
}
