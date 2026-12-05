import { ShopMode } from '../contract';

export interface StoredYooKassaShop {
  id: string;
  businessId: string;
  shopId: string;
  shopName: string;
  mode: ShopMode;
  secretCiphertext: string;
  secretMask: string;
  receiptsEnabled: boolean;
  status: 'connected' | 'disconnected';
  connectedAt: Date;
  disconnectedAt: Date | null;
}

export interface YooKassaRepository {
  findByBusinessId(businessId: string): Promise<StoredYooKassaShop | null>;
  save(shop: StoredYooKassaShop): Promise<void>;
}

export const YOOKASSA_REPOSITORY = Symbol('YOOKASSA_REPOSITORY');
