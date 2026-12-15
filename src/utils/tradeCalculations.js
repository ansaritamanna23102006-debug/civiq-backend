import { roundMetric } from "./indicatorCalculations.js";

export function calculateTradeBalance(records = []) {
  if (!Array.isArray(records) || records.length === 0) {
    return {
      available: false,
      totalExports: null,
      totalImports: null,
      tradeBalance: null,
      currency: null,
      unit: null,
      reason: "No verified trade records available for the selected scope",
    };
  }

  const currencies = new Set(records.map((r) => r.currency));
  const units = new Set(records.map((r) => r.unit));
  const categories = new Set(records.map((r) => r.tradeCategory));
  const years = new Set(records.map((r) => r.reportingYear));
  const periodTypes = new Set(records.map((r) => r.periodType));
  const periodLabels = new Set(records.map((r) => r.periodLabel));

  if (currencies.size > 1) {
    return {
      available: false,
      totalExports: null,
      totalImports: null,
      tradeBalance: null,
      currency: null,
      unit: null,
      reason: "Cannot aggregate trade records across incompatible currencies",
    };
  }
  if (units.size > 1) {
    return {
      available: false,
      totalExports: null,
      totalImports: null,
      tradeBalance: null,
      currency: null,
      unit: null,
      reason: "Cannot aggregate trade records across incompatible units",
    };
  }
  if (categories.size > 1) {
    return {
      available: false,
      totalExports: null,
      totalImports: null,
      tradeBalance: null,
      currency: null,
      unit: null,
      reason: "Cannot calculate combined trade balance across incompatible trade categories",
    };
  }
  if (years.size > 1 || periodTypes.size > 1 || periodLabels.size > 1) {
    return {
      available: false,
      totalExports: null,
      totalImports: null,
      tradeBalance: null,
      currency: null,
      unit: null,
      reason: "Cannot aggregate trade records across different reporting periods",
    };
  }

  const exportsList = records.filter((r) => r.tradeType === "EXPORT");
  const importsList = records.filter((r) => r.tradeType === "IMPORT");

  const [currency] = currencies;
  const [unit] = units;
  const [tradeCategory] = categories;
  const [reportingYear] = years;
  const [periodType] = periodTypes;
  const [periodLabel] = periodLabels;

  const totalExports =
    exportsList.length > 0
      ? roundMetric(
          exportsList.reduce((sum, r) => sum + r.value, 0),
          4
        )
      : null;
  const totalImports =
    importsList.length > 0
      ? roundMetric(
          importsList.reduce((sum, r) => sum + r.value, 0),
          4
        )
      : null;

  if (totalExports === null || totalImports === null) {
    return {
      available: false,
      totalExports,
      totalImports,
      tradeBalance: null,
      currency,
      unit,
      tradeCategory,
      reportingYear,
      periodType,
      periodLabel,
      reason: "Both verified export and import records are required to compute trade balance",
    };
  }

  return {
    available: true,
    totalExports,
    totalImports,
    tradeBalance: roundMetric(totalExports - totalImports, 4),
    currency,
    unit,
    tradeCategory,
    reportingYear,
    periodType,
    periodLabel,
  };
}
