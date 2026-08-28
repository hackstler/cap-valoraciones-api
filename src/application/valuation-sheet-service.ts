import {
  Status,
  type PendingRow,
  type PrepareSheetRequest,
  type SheetOptions,
  type WriteResultRequest,
} from "../contracts.js";
import { buildColumnConfig, columnLetterToIndex, indexToColumnLetter } from "../sheets/columns.js";
import { buildAverageFormula } from "../sheets/formulas.js";
import type {
  SheetsGateway,
  SpreadsheetMetadata,
  ValueRangeInput,
} from "./ports/sheets-gateway.js";

const EMPTY_ROW_STOP_THRESHOLD = 5;
const isComplete = (status: string): boolean => status === Status.OK || status === Status.SKIP;
const quoteTab = (tabName: string): string => `'${tabName.replace(/'/g, "''")}'`;

const hasPositiveValue = (value: unknown): boolean => {
  if (typeof value === "number") return Number.isFinite(value) && value > 0;
  const digits = String(value ?? "").replace(/\D/g, "");
  return digits !== "" && Number(digits) > 0;
};

export class ValuationSheetService {
  private readonly metadataCache = new Map<string, { value: SpreadsheetMetadata; expiresAt: number }>();

  constructor(private readonly gateway: SheetsGateway) {}

  async verify(sheetId: string, tabName: string): Promise<{ title: string; locale: string }> {
    const metadata = await this.getMetadata(sheetId);
    if (!metadata.sheets.some((sheet) => sheet.title === tabName)) {
      throw new Error(`No se encontro la pestana "${tabName}" en el Google Sheet`);
    }
    return { title: metadata.title, locale: metadata.locale };
  }

  async prepare(request: PrepareSheetRequest): Promise<{ rows: PendingRow[]; locale: string }> {
    const metadata = await this.verify(request.sheetId, request.options.tabName);
    const rows = await this.readPendingRows(request.sheetId, request.options);
    await this.writeHeaders(request.sheetId, request.options);
    await this.formatPriceColumns(request.sheetId, request.options);
    await this.repairAverageFormulas(request.sheetId, request.options, metadata.locale);
    return { rows, locale: metadata.locale };
  }

  async writeResult(request: WriteResultRequest): Promise<void> {
    const metadata = await this.verify(request.sheetId, request.options.tabName);
    const c = buildColumnConfig(request.options.colRefCatastral, request.options.colResultStart);
    const formula = buildAverageFormula(c, request.rowIndex, metadata.locale);
    const cell = (column: string, value: string | number): ValueRangeInput => ({
      range: `${quoteTab(request.options.tabName)}!${column}${request.rowIndex}`,
      values: [[value]],
    });

    let data: ValueRangeInput[];
    if (request.provider === "idealista") {
      data = request.result.status === Status.OK
        ? [
            cell(c.precioMinIdealistaLetter, request.result.minVenta),
            cell(c.precioMaxIdealistaLetter, request.result.maxVenta),
            cell(c.precioMedioLetter, formula),
            cell(c.estadoIdealistaLetter, Status.OK),
            cell(c.errorIdealistaLetter, "OK"),
          ]
        : [
            cell(c.precioMinIdealistaLetter, request.result.status === Status.SKIP ? 0 : ""),
            cell(c.precioMaxIdealistaLetter, request.result.status === Status.SKIP ? 0 : ""),
            cell(c.precioMedioLetter, formula),
            cell(c.estadoIdealistaLetter, request.result.status),
            cell(c.errorIdealistaLetter, request.result.error),
          ];
    } else {
      data = request.result.status === Status.OK
        ? [
            cell(c.precioBbvaLetter, request.result.precioCompra),
            cell(c.precioMedioLetter, formula),
            cell(c.estadoBbvaLetter, Status.OK),
            cell(c.errorBbvaLetter, "OK"),
          ]
        : [
            cell(c.precioBbvaLetter, request.result.status === Status.SKIP ? 0 : ""),
            cell(c.precioMedioLetter, formula),
            cell(c.estadoBbvaLetter, request.result.status),
            cell(c.errorBbvaLetter, request.result.error),
          ];
    }
    await this.gateway.writeValues(request.sheetId, data);
  }

  private async readPendingRows(sheetId: string, options: SheetOptions): Promise<PendingRow[]> {
    const c = buildColumnConfig(options.colRefCatastral, options.colResultStart);
    const lastColumn = indexToColumnLetter(Math.max(c.errorBbvaIndex, c.refCatastralIndex));
    const values = await this.gateway.getValues(
      sheetId,
      `${quoteTab(options.tabName)}!A2:${lastColumn}`,
    );
    const pending: PendingRow[] = [];
    let consecutiveEmptyRows = 0;

    for (let index = 0; index < values.length; index++) {
      const rawRow: unknown[] = values[index] ?? [];
      const rowIndex = index + 2;
      if (options.startFromRow && rowIndex < options.startFromRow) continue;
      const refCatastral = String(rawRow[c.refCatastralIndex] || "").trim();
      if (!refCatastral) {
        consecutiveEmptyRows++;
        if (consecutiveEmptyRows >= EMPTY_ROW_STOP_THRESHOLD) break;
        continue;
      }
      consecutiveEmptyRows = 0;

      const idealistaStatus = String(rawRow[c.estadoIdealistaIndex] || "").toUpperCase();
      const idealistaError = String(rawRow[c.errorIdealistaIndex] || "");
      const obsoleteSkip = idealistaStatus === Status.SKIP && (
        idealistaError.includes("Boton 'Continuar' no encontrado") ||
        idealistaError.includes("Checkbox privacy no encontrado")
      );
      const invalidIdealistaOk = idealistaStatus === Status.OK && (
        !hasPositiveValue(rawRow[c.precioMinIdealistaIndex]) ||
        !hasPositiveValue(rawRow[c.precioMaxIdealistaIndex])
      );
      const needsIdealista = options.providersEnabled.idealista && (
        !isComplete(idealistaStatus) || obsoleteSkip || invalidIdealistaOk
      );

      const bbvaStatus = String(rawRow[c.estadoBbvaIndex] || "").toUpperCase();
      const invalidBbvaOk = bbvaStatus === Status.OK && !hasPositiveValue(rawRow[c.precioBbvaIndex]);
      const needsBbva = options.providersEnabled.bbva && (!isComplete(bbvaStatus) || invalidBbvaOk);
      if (needsIdealista || needsBbva) pending.push({ rowIndex, refCatastral, needsIdealista, needsBbva });
    }
    return pending;
  }

  private async writeHeaders(sheetId: string, options: SheetOptions): Promise<void> {
    const c = buildColumnConfig(options.colRefCatastral, options.colResultStart);
    const cell = (column: string, value: string): ValueRangeInput => ({
      range: `${quoteTab(options.tabName)}!${column}1`, values: [[value]],
    });
    await this.gateway.writeValues(sheetId, [
      cell(c.precioMinIdealistaLetter, "Min Idealista"),
      cell(c.precioMaxIdealistaLetter, "Max Idealista"),
      cell(c.precioBbvaLetter, "BBVA"),
      cell(c.precioMedioLetter, "Media"),
      cell(c.screenshotIdealistaLetter, "Screenshot Idealista"),
      cell(c.estadoIdealistaLetter, "Estado Idealista"),
      cell(c.errorIdealistaLetter, "Error Idealista"),
      cell(c.screenshotBbvaLetter, "Screenshot BBVA"),
      cell(c.estadoBbvaLetter, "Estado BBVA"),
      cell(c.errorBbvaLetter, "Error BBVA"),
    ]);
  }

  private async repairAverageFormulas(sheetId: string, options: SheetOptions, locale: string): Promise<void> {
    const c = buildColumnConfig(options.colRefCatastral, options.colResultStart);
    const values = await this.gateway.getValues(
      sheetId,
      `${quoteTab(options.tabName)}!${c.refCatastralLetter}2:${c.refCatastralLetter}`,
    );
    const data = values.flatMap((row, index): ValueRangeInput[] => {
      if (!String(row?.[0] || "").trim()) return [];
      const rowIndex = index + 2;
      return [{
        range: `${quoteTab(options.tabName)}!${c.precioMedioLetter}${rowIndex}`,
        values: [[buildAverageFormula(c, rowIndex, locale)]],
      }];
    });
    if (data.length) await this.gateway.writeValues(sheetId, data);
  }

  private async formatPriceColumns(sheetId: string, options: SheetOptions): Promise<void> {
    const metadata = await this.getMetadata(sheetId);
    const sheet = metadata.sheets.find((item) => item.title === options.tabName);
    if (!sheet) throw new Error(`No se encontro la pestana "${options.tabName}"`);
    const start = columnLetterToIndex(options.colResultStart);
    await this.gateway.formatCurrencyColumns(sheetId, sheet.id, [start, start + 1, start + 2, start + 3]);
  }

  private async getMetadata(sheetId: string): Promise<SpreadsheetMetadata> {
    const cached = this.metadataCache.get(sheetId);
    if (cached && cached.expiresAt > Date.now()) return cached.value;
    const value = await this.gateway.getMetadata(sheetId);
    this.metadataCache.set(sheetId, { value, expiresAt: Date.now() + 10 * 60 * 1000 });
    return value;
  }
}
