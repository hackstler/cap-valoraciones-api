export interface SpreadsheetMetadata {
  title: string;
  locale: string;
  sheets: Array<{ title: string; id: number }>;
}

export interface ValueRangeInput {
  range: string;
  values: Array<Array<string | number>>;
}

export interface SheetsGateway {
  getMetadata(sheetId: string): Promise<SpreadsheetMetadata>;
  getValues(sheetId: string, range: string): Promise<unknown[][]>;
  writeValues(sheetId: string, data: ValueRangeInput[]): Promise<void>;
  formatCurrencyColumns(sheetId: string, sheetGid: number, columns: number[]): Promise<void>;
}
