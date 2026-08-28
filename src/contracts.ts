export const Status = {
  OK: "OK",
  SKIP: "SKIP",
  ERROR: "ERROR",
} as const;

export type StatusValue = (typeof Status)[keyof typeof Status];
export type Provider = "idealista" | "bbva";

export interface SheetOptions {
  tabName: string;
  colRefCatastral: string;
  colResultStart: string;
  providersEnabled: { idealista: boolean; bbva: boolean };
  startFromRow?: number;
}

export interface PrepareSheetRequest {
  sheetId: string;
  options: SheetOptions;
}

export interface PendingRow {
  rowIndex: number;
  refCatastral: string;
  needsIdealista: boolean;
  needsBbva: boolean;
}

export type IdealistaResult =
  | { status: "OK"; minVenta: number; maxVenta: number }
  | { status: "SKIP" | "ERROR"; error: string };

export type BbvaResult =
  | { status: "OK"; precioCompra: number }
  | { status: "SKIP" | "ERROR"; error: string };

export type WriteResultRequest =
  | {
      sheetId: string;
      options: SheetOptions;
      provider: "idealista";
      rowIndex: number;
      result: IdealistaResult;
    }
  | {
      sheetId: string;
      options: SheetOptions;
      provider: "bbva";
      rowIndex: number;
      result: BbvaResult;
    };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const requireString = (obj: Record<string, unknown>, key: string): string => {
  const value = obj[key];
  if (typeof value !== "string" || !value.trim()) throw new Error(`${key} must be a non-empty string`);
  return value.trim();
};

const parseColumn = (obj: Record<string, unknown>, key: string): string => {
  const value = requireString(obj, key).toUpperCase();
  if (!/^[A-Z]{1,3}$/.test(value)) throw new Error(`${key} must be a column letter`);
  return value;
};

export const parseSheetOptions = (value: unknown): SheetOptions => {
  if (!isObject(value)) throw new Error("options must be an object");
  if (!isObject(value.providersEnabled)) throw new Error("providersEnabled must be an object");

  const startFromRow = value.startFromRow === undefined || value.startFromRow === null || value.startFromRow === ""
    ? undefined
    : Number(value.startFromRow);
  if (startFromRow !== undefined && (!Number.isInteger(startFromRow) || startFromRow < 2)) {
    throw new Error("startFromRow must be an integer greater than or equal to 2");
  }

  const options: SheetOptions = {
    tabName: requireString(value, "tabName"),
    colRefCatastral: parseColumn(value, "colRefCatastral"),
    colResultStart: parseColumn(value, "colResultStart"),
    providersEnabled: {
      idealista: value.providersEnabled.idealista === true,
      bbva: value.providersEnabled.bbva === true,
    },
  };
  if (startFromRow !== undefined) options.startFromRow = startFromRow;
  return options;
};

export const parsePrepareSheetRequest = (value: unknown): PrepareSheetRequest => {
  if (!isObject(value)) throw new Error("body must be an object");
  return { sheetId: requireString(value, "sheetId"), options: parseSheetOptions(value.options) };
};

const positiveNumber = (obj: Record<string, unknown>, key: string): number => {
  const value = Number(obj[key]);
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${key} must be a positive number`);
  return Math.round(value);
};

export const parseWriteResultRequest = (value: unknown): WriteResultRequest => {
  if (!isObject(value) || !isObject(value.result)) throw new Error("body and result must be objects");
  const sheetId = requireString(value, "sheetId");
  const options = parseSheetOptions(value.options);
  const provider = requireString(value, "provider") as Provider;
  if (provider !== "idealista" && provider !== "bbva") throw new Error("provider must be idealista or bbva");

  const rowIndex = Number(value.rowIndex);
  if (!Number.isInteger(rowIndex) || rowIndex < 2) throw new Error("rowIndex must be an integer >= 2");

  const status = requireString(value.result, "status") as StatusValue;
  if (!Object.values(Status).includes(status)) throw new Error("result.status must be OK, SKIP or ERROR");

  if (status !== Status.OK) {
    const error = requireString(value.result, "error");
    return { sheetId, options, provider, rowIndex, result: { status, error } } as WriteResultRequest;
  }

  if (provider === "idealista") {
    const minVenta = positiveNumber(value.result, "minVenta");
    const maxVenta = positiveNumber(value.result, "maxVenta");
    if (minVenta > maxVenta) throw new Error("minVenta cannot be greater than maxVenta");
    return { sheetId, options, provider, rowIndex, result: { status, minVenta, maxVenta } };
  }

  return {
    sheetId,
    options,
    provider,
    rowIndex,
    result: { status, precioCompra: positiveNumber(value.result, "precioCompra") },
  };
};
