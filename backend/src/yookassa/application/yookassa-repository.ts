export interface StoredYooKassaConnection {
  id: string;
  businessId: string;
  secretCiphertext: string;
  secretMask: string;
  status: 'connected' | 'disconnected';
  connectedAt: Date;
  disconnectedAt: Date | null;
}

export interface YooKassaRepository {
  findByBusinessId(businessId: string): Promise<StoredYooKassaConnection | null>;
  save(connection: StoredYooKassaConnection): Promise<void>;
}

export const YOOKASSA_REPOSITORY = Symbol('YOOKASSA_REPOSITORY');
