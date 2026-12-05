import {
  VerifyYooKassaResponse,
  YooKassaView,
  emptyYooKassaView,
  receiptsNotice,
} from '../contract';
import { ShopProfile } from './yookassa-api';
import { StoredYooKassaShop } from './yookassa-repository';

export function presentShop(row: StoredYooKassaShop | null): YooKassaView {
  if (!row) return emptyYooKassaView();
  return {
    status: row.status,
    shopId: row.shopId,
    shopName: row.shopName,
    mode: row.mode,
    receiptsEnabled: row.receiptsEnabled,
    secretKeyMask: row.secretMask,
  };
}

export function presentProfile(profile: ShopProfile): VerifyYooKassaResponse {
  return {
    shopId: profile.shopId,
    shopName: profile.shopName,
    mode: profile.mode,
    receiptsEnabled: profile.receiptsEnabled,
    receiptsNotice: receiptsNotice(profile.receiptsEnabled),
  };
}
