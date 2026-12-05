import { Inject, Injectable } from '@nestjs/common';
import { DialogListResponse } from '../contract';
import { DIALOG_REPOSITORY, DialogRepository } from './dialog-repository';
import { presentDialog } from './dialog-view';

@Injectable()
export class ListDialogs {
  constructor(@Inject(DIALOG_REPOSITORY) private readonly dialogs: DialogRepository) {}

  async execute(businessId: string): Promise<DialogListResponse> {
    const rows = await this.dialogs.listDialogs(businessId);
    return { dialogs: rows.map(({ dialog, lastMessage }) => presentDialog(dialog, lastMessage)) };
  }
}
