import { google, type Auth, type sheets_v4 } from "googleapis";
import type {
  SheetsGateway,
  SpreadsheetMetadata,
  ValueRangeInput,
} from "../../application/ports/sheets-gateway.js";

export class GoogleSheetsGateway implements SheetsGateway {
  private readonly client: sheets_v4.Sheets;

  constructor(auth: Auth.GoogleAuth | Auth.OAuth2Client) {
    this.client = google.sheets({ version: "v4", auth });
  }

  async getMetadata(sheetId: string): Promise<SpreadsheetMetadata> {
    const response = await this.client.spreadsheets.get({
      spreadsheetId: sheetId,
      fields: "properties(title,locale),sheets.properties(sheetId,title)",
    });
    return {
      title: response.data.properties?.title || "",
      locale: response.data.properties?.locale || "en_US",
      sheets: (response.data.sheets || []).flatMap((sheet) => {
        const title = sheet.properties?.title;
        const id = sheet.properties?.sheetId;
        return title && id !== undefined && id !== null ? [{ title, id }] : [];
      }),
    };
  }

  async getValues(sheetId: string, range: string): Promise<unknown[][]> {
    const response = await this.client.spreadsheets.values.get({ spreadsheetId: sheetId, range });
    return response.data.values || [];
  }

  async writeValues(sheetId: string, data: ValueRangeInput[]): Promise<void> {
    await this.client.spreadsheets.values.batchUpdate({
      spreadsheetId: sheetId,
      requestBody: { valueInputOption: "USER_ENTERED", data },
    });
  }

  async formatCurrencyColumns(sheetId: string, sheetGid: number, columns: number[]): Promise<void> {
    await this.client.spreadsheets.batchUpdate({
      spreadsheetId: sheetId,
      requestBody: {
        requests: columns.map((column) => ({
          repeatCell: {
            range: {
              sheetId: sheetGid,
              startRowIndex: 1,
              startColumnIndex: column,
              endColumnIndex: column + 1,
            },
            cell: { userEnteredFormat: { numberFormat: { type: "CURRENCY", pattern: "#,##0 €" } } },
            fields: "userEnteredFormat.numberFormat",
          },
        })),
      },
    });
  }
}
