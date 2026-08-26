import type { ColumnConfig } from "./columns.js";

const LANGUAGES: Record<string, { IF: string; AND: string; ISNUMBER: string; AVERAGE: string; sep: string }> = {
  en: { IF: "IF", AND: "AND", ISNUMBER: "ISNUMBER", AVERAGE: "AVERAGE", sep: "," },
  es: { IF: "SI", AND: "Y", ISNUMBER: "ESNUMERO", AVERAGE: "PROMEDIO", sep: ";" },
  fr: { IF: "SI", AND: "ET", ISNUMBER: "ESTNUM", AVERAGE: "MOYENNE", sep: ";" },
  de: { IF: "WENN", AND: "UND", ISNUMBER: "ISTZAHL", AVERAGE: "MITTELWERT", sep: ";" },
  it: { IF: "SE", AND: "E", ISNUMBER: "VAL.NUMERO", AVERAGE: "MEDIA", sep: ";" },
  pt: { IF: "SE", AND: "E", ISNUMBER: "ÉNÚM", AVERAGE: "MÉDIA", sep: ";" },
};

export const buildAverageFormula = (columns: ColumnConfig, row: number, locale: string): string => {
  const lang = locale.split("_")[0].toLowerCase();
  const f = LANGUAGES[lang] || LANGUAGES.en;
  const s = f.sep;
  const min = `${columns.precioMinIdealistaLetter}${row}`;
  const max = `${columns.precioMaxIdealistaLetter}${row}`;
  const bbva = `${columns.precioBbvaLetter}${row}`;
  return `=${f.IF}(${f.AND}(${f.ISNUMBER}(${min})${s}${f.ISNUMBER}(${max})${s}${f.ISNUMBER}(${bbva}))${s}${f.AVERAGE}(${min}${s}${max}${s}${bbva})${s}${f.IF}(${f.AND}(${f.ISNUMBER}(${min})${s}${f.ISNUMBER}(${max}))${s}${f.AVERAGE}(${min}${s}${max})${s}${f.IF}(${f.ISNUMBER}(${bbva})${s}${bbva}${s}"")))`;
};
