import { ShopProfile, YooKassaApi, YooKassaCallFailed, YooKassaUnauthorized } from '../src/yookassa/application/yookassa-api';
import { StoredYooKassaShop, YooKassaRepository } from '../src/yookassa/application/yookassa-repository';

export class FakeYooKassa implements YooKassaApi {
  readonly calls: string[] = [];
  private readonly shops = new Map<string, ShopProfile>();
  unauthorized = false;
  down = false;

  allow(secretKey: string, profile: ShopProfile): void {
    this.shops.set(`${profile.shopId}:${secretKey}`, profile);
  }

  async me(shopId: string, secretKey: string): Promise<ShopProfile> {
    this.calls.push('me');
    if (this.down) throw new YooKassaCallFailed();
    if (this.unauthorized) throw new YooKassaUnauthorized();
    const profile = this.shops.get(`${shopId}:${secretKey}`);
    if (!profile) throw new YooKassaUnauthorized();
    return profile;
  }
}

export class MemoryYooKassaShops implements YooKassaRepository {
  rows: StoredYooKassaShop[] = [];

  async findByBusinessId(businessId: string): Promise<StoredYooKassaShop | null> {
    return this.rows.find((row) => row.businessId === businessId) ?? null;
  }

  async save(shop: StoredYooKassaShop): Promise<void> {
    const index = this.rows.findIndex((row) => row.businessId === shop.businessId);
    if (index >= 0) this.rows[index] = shop;
    else this.rows.push(shop);
  }
}
