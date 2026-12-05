import { Injectable } from '@nestjs/common';
import { YooKassaReadiness, YooKassaState } from '../application/yookassa-readiness';

/** Магазин ЮKassa ещё не подключается. Порт ничего не запрашивает по сети. */
@Injectable()
export class DisconnectedYooKassa implements YooKassaReadiness {
  async forBusiness(): Promise<YooKassaState> {
    return { connected: false, receiptsEnabled: false };
  }
}
