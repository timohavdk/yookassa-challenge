import { VerifyYooKassaResponse, YooKassaView, emptyYooKassaView } from '../contract';
import { StoredYooKassaConnection } from './yookassa-repository';

export function presentConnection(row: StoredYooKassaConnection | null): YooKassaView {
  if (!row) return emptyYooKassaView();
  return {
    status: row.status,
    tokenMask: row.secretMask,
  };
}

export function presentVerification(tokenMask: string, tools: string[]): VerifyYooKassaResponse {
  return { tokenMask, tools };
}
