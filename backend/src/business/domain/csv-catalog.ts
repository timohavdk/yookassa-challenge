import {
  CATALOG_TEMPLATE_PATH,
  CatalogPreviewRow,
  catalogItemIssues,
  interpretCatalogFields,
} from '../contract';

export interface ParsedCatalogCsv {
  recognized: boolean;
  rows: CatalogPreviewRow[];
  templateUrl: string;
}

const HEADER_ALIASES: Record<string, 'name' | 'description' | 'type' | 'price' | 'vatRate'> = {
  name: 'name',
  название: 'name',
  наименование: 'name',
  description: 'description',
  описание: 'description',
  type: 'type',
  тип: 'type',
  price: 'price',
  цена: 'price',
  vat: 'vatRate',
  vatrate: 'vatRate',
  ндс: 'vatRate',
  'ставка ндс': 'vatRate',
};

const REQUIRED = ['name', 'type', 'price', 'vatRate'] as const;

export function parseCatalogCsv(content: string): ParsedCatalogCsv {
  const unrecognized: ParsedCatalogCsv = {
    recognized: false,
    rows: [],
    templateUrl: CATALOG_TEMPLATE_PATH,
  };
  if (!content || content.includes('\u0000')) return unrecognized;

  const text = content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = text.split('\n');
  const headerIndex = lines.findIndex((line) => line.trim().length > 0);
  if (headerIndex < 0) return unrecognized;

  const delimiter = detectDelimiter(lines[headerIndex] ?? '');
  const headerCells = splitCsvLine(lines[headerIndex] ?? '', delimiter).map(headerKey);
  const columns = new Map<string, number>();
  headerCells.forEach((key, index) => {
    if (key && !columns.has(key)) columns.set(key, index);
  });
  if (REQUIRED.some((key) => !columns.has(key))) return unrecognized;

  const rows: CatalogPreviewRow[] = [];
  for (let index = headerIndex + 1; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    if (!line.trim()) continue;
    const cells = splitCsvLine(line, delimiter);
    const read = (key: string) => {
      const cellIndex = columns.get(key);
      if (cellIndex === undefined) return '';
      return cells[cellIndex] ?? '';
    };
    const interpreted = interpretCatalogFields({
      name: read('name'),
      description: read('description'),
      type: read('type'),
      price: read('price'),
      vatRate: read('vatRate'),
    });
    rows.push({
      line: index + 1,
      ...interpreted,
      errors: catalogItemIssues(interpreted).map((issue) => issue.message),
    });
  }

  return { recognized: true, rows, templateUrl: CATALOG_TEMPLATE_PATH };
}

function headerKey(cell: string): string | null {
  const key = cell.replace(/^\uFEFF/, '').trim().toLowerCase().replace(/\s+/g, ' ');
  return HEADER_ALIASES[key] ?? null;
}

function detectDelimiter(headerLine: string): string {
  const commas = countChar(headerLine, ',');
  const semis = countChar(headerLine, ';');
  const tabs = countChar(headerLine, '\t');
  if (semis > commas && semis >= tabs) return ';';
  if (tabs > commas && tabs > semis) return '\t';
  return ',';
}

function countChar(value: string, char: string): number {
  return value.split(char).length - 1;
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (quoted) {
      if (char === '"') {
        if (line[index + 1] === '"') {
          current += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        current += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
      continue;
    }
    if (char === delimiter) {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }
  cells.push(current.trim());
  return cells;
}
