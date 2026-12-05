import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { SecretBox } from '../bot/domain/secret-box';
import { BusinessModule } from '../business/business.module';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import { YOOKASSA_READINESS } from '../invoices/application/yookassa-readiness';
import { GetYooKassa } from './application/get-yookassa';
import { McpToolCall } from './application/mcp-tool-call';
import { SaveYooKassa } from './application/save-yookassa';
import { StoredYooKassaReadiness } from './application/stored-yookassa-readiness';
import { VerifyYooKassa } from './application/verify-yookassa';
import { YOOKASSA_MCP } from './application/yookassa-mcp';
import { YooKassaChecklist } from './application/yookassa-checklist';
import { YooKassaEvents } from './application/yookassa-events';
import { YOOKASSA_REPOSITORY } from './application/yookassa-repository';
import { YooKassaController } from './http/yookassa.controller';
import { HttpAgentMcp } from './infrastructure/http-agent-mcp';
import { YooKassaConnectionOrm } from './infrastructure/persistence/yookassa-connection.orm-entity';
import { TypeOrmYooKassaStore } from './infrastructure/typeorm-yookassa-store';

@Module({
  imports: [
    AuthModule,
    BusinessModule,
    TypeOrmModule.forFeature([YooKassaConnectionOrm]),
  ],
  controllers: [YooKassaController],
  providers: [
    VerifyYooKassa,
    SaveYooKassa,
    GetYooKassa,
    YooKassaChecklist,
    YooKassaEvents,
    StoredYooKassaReadiness,
    McpToolCall,
    TypeOrmYooKassaStore,
    {
      provide: SecretBox,
      useFactory: (config: AppConfig) => new SecretBox(Buffer.from(config.secretsKey, 'hex')),
      inject: [APP_CONFIG],
    },
    {
      provide: YOOKASSA_MCP,
      useFactory: (config: AppConfig) => new HttpAgentMcp(config.agentUrl, config.agentServiceToken),
      inject: [APP_CONFIG],
    },
    { provide: YOOKASSA_REPOSITORY, useExisting: TypeOrmYooKassaStore },
    { provide: YOOKASSA_READINESS, useExisting: StoredYooKassaReadiness },
  ],
  exports: [YooKassaChecklist, YOOKASSA_READINESS, YOOKASSA_MCP, McpToolCall],
})
export class YooKassaModule {}
