import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../../config/app-config';
import { StoredContextVersion } from '../application/context-repository';

@Injectable()
export class HttpAgentContextPublisher {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  async publish(businessId: string, versions: StoredContextVersion[]): Promise<void> {
    if (!this.config.agentUrl) return;
    const body = {
      versions: versions.map((version) => ({
        version: version.version,
        status: version.status,
        name: version.name,
        description: version.description,
        catalog: version.catalog.map((item) => ({
          id: item.id,
          name: item.name,
          description: item.description,
          type: item.type,
          price: item.price,
          vatRate: item.vatRate,
        })),
      })),
    };
    try {
      await fetch(`${this.config.agentUrl}/v1/context`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.config.agentServiceToken}`,
          'X-Business-Id': businessId,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(500),
      });
    } catch (error) {
      console.error('agent context publish failed', error);
    }
  }
}
