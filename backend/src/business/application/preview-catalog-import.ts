import { Injectable } from '@nestjs/common';
import { ApiException } from '../../common/api.exception';
import { CATALOG_TEMPLATE_PATH, CatalogPreviewResponse } from '../contract';
import { parseCatalogCsv } from '../domain/csv-catalog';

@Injectable()
export class PreviewCatalogImport {
  execute(file: { buffer?: Buffer } | undefined): CatalogPreviewResponse {
    if (!file?.buffer?.length) {
      throw unrecognized();
    }
    const parsed = parseCatalogCsv(file.buffer.toString('utf8'));
    if (!parsed.recognized) throw unrecognized();
    return { rows: parsed.rows };
  }
}

function unrecognized(): ApiException {
  return new ApiException(422, 'file_unrecognized', 'Файл не распознан', {
    templateUrl: CATALOG_TEMPLATE_PATH,
  });
}
