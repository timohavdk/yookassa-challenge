/** Открытый черновик счёта помечается устаревшим, когда клиент пишет новое сообщение. */
export interface DraftFreshness {
  markStale(businessId: string, dialogId: string): Promise<void>;
}

export const DRAFT_FRESHNESS = Symbol('DRAFT_FRESHNESS');
