export const columnLetterToIndex = (letter: string): number => {
  let index = 0;
  for (const char of letter.toUpperCase()) index = index * 26 + char.charCodeAt(0) - 64;
  return index - 1;
};

export const indexToColumnLetter = (index: number): string => {
  let letter = "";
  let value = index + 1;
  while (value > 0) {
    value--;
    letter = String.fromCharCode(65 + (value % 26)) + letter;
    value = Math.floor(value / 26);
  }
  return letter;
};

export interface ColumnConfig {
  refCatastralIndex: number;
  refCatastralLetter: string;
  precioMinIdealistaLetter: string;
  precioMinIdealistaIndex: number;
  precioMaxIdealistaLetter: string;
  precioMaxIdealistaIndex: number;
  precioBbvaLetter: string;
  precioBbvaIndex: number;
  precioMedioLetter: string;
  screenshotIdealistaLetter: string;
  estadoIdealistaLetter: string;
  estadoIdealistaIndex: number;
  errorIdealistaLetter: string;
  errorIdealistaIndex: number;
  screenshotBbvaLetter: string;
  estadoBbvaLetter: string;
  estadoBbvaIndex: number;
  errorBbvaLetter: string;
  errorBbvaIndex: number;
}

export const buildColumnConfig = (refColumn: string, resultStartColumn: string): ColumnConfig => {
  const start = columnLetterToIndex(resultStartColumn);
  return {
    refCatastralIndex: columnLetterToIndex(refColumn),
    refCatastralLetter: refColumn,
    precioMinIdealistaLetter: indexToColumnLetter(start),
    precioMinIdealistaIndex: start,
    precioMaxIdealistaLetter: indexToColumnLetter(start + 1),
    precioMaxIdealistaIndex: start + 1,
    precioBbvaLetter: indexToColumnLetter(start + 2),
    precioBbvaIndex: start + 2,
    precioMedioLetter: indexToColumnLetter(start + 3),
    screenshotIdealistaLetter: indexToColumnLetter(start + 4),
    estadoIdealistaLetter: indexToColumnLetter(start + 5),
    estadoIdealistaIndex: start + 5,
    errorIdealistaLetter: indexToColumnLetter(start + 6),
    errorIdealistaIndex: start + 6,
    screenshotBbvaLetter: indexToColumnLetter(start + 7),
    estadoBbvaLetter: indexToColumnLetter(start + 8),
    estadoBbvaIndex: start + 8,
    errorBbvaLetter: indexToColumnLetter(start + 9),
    errorBbvaIndex: start + 9,
  };
};
