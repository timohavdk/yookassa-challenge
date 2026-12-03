import {
  Controller,
  Get,
  Header,
  HttpCode,
  Post,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { SessionGuard } from '../../auth/http/session.guard';
import { CATALOG_TEMPLATE_CSV } from '../contract';
import { PreviewCatalogImport } from '../application/preview-catalog-import';

@Controller('catalog/import')
export class CatalogImportController {
  constructor(private readonly previewCatalog: PreviewCatalogImport) {}

  @Post('preview')
  @HttpCode(200)
  @UseGuards(SessionGuard)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 1_000_000 } }))
  preview(@UploadedFile() file?: { buffer?: Buffer }) {
    return this.previewCatalog.execute(file);
  }

  @Get('template')
  @Header('Content-Disposition', 'attachment; filename="catalog-template.csv"')
  template(@Res() response: Response) {
    response.type('text/csv; charset=utf-8');
    response.send(CATALOG_TEMPLATE_CSV);
  }
}
