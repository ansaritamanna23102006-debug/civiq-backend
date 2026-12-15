export function roundMetric(value, decimals = 4) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function validateValueForDataType(value, dataType) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "value must be a finite number";
  }

  switch (dataType) {
    case "PERCENTAGE":
      if (value < -1000 || value > 1000) {
        return "PERCENTAGE value must be between -1000 and 1000";
      }
      return null;
    case "COUNT":
      if (value < 0) {
        return "COUNT value cannot be negative";
      }
      return null;
    case "INDEX":
      if (value < 0) {
        return "INDEX value cannot be negative";
      }
      return null;
    case "NUMBER":
    case "CURRENCY":
    case "RATIO":
      return null;
    default:
      return "Unsupported dataType";
  }
}

export function calculateAbsoluteChange(currentValue, previousValue) {
  if (
    typeof currentValue !== "number" ||
    !Number.isFinite(currentValue) ||
    typeof previousValue !== "number" ||
    !Number.isFinite(previousValue)
  ) {
    return null;
  }
  return roundMetric(currentValue - previousValue, 4);
}

export function calculatePercentageChange(
  currentValue,
  previousValue,
  { currentUnit, previousUnit } = {}
) {
  if (
    typeof currentValue !== "number" ||
    !Number.isFinite(currentValue) ||
    typeof previousValue !== "number" ||
    !Number.isFinite(previousValue)
  ) {
    return null;
  }

  if (currentUnit && previousUnit && currentUnit !== previousUnit) {
    return null;
  }

  if (previousValue === 0) {
    return null;
  }

  return roundMetric(((currentValue - previousValue) / Math.abs(previousValue)) * 100, 2);
}

export function sortObservationsChronologically(observations = [], order = "asc") {
  const factor = order === "desc" ? -1 : 1;
  return [...observations].sort((a, b) => {
    if (a.reportingYear !== b.reportingYear) {
      return (a.reportingYear - b.reportingYear) * factor;
    }
    const endA = a.periodEnd ? new Date(a.periodEnd).getTime() : 0;
    const endB = b.periodEnd ? new Date(b.periodEnd).getTime() : 0;
    if (endA !== endB) {
      return (endA - endB) * factor;
    }
    const updA = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
    const updB = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
    return (updA - updB) * factor;
  });
}

export function findLatestObservation(observations = []) {
  if (!Array.isArray(observations) || observations.length === 0) return null;
  return sortObservationsChronologically(observations, "desc")[0];
}

export function computeTrend(observations = []) {
  if (!Array.isArray(observations) || observations.length < 2) {
    return {
      trend: "UNKNOWN",
      sufficientData: false,
      reason: "At least two verified observations are required to determine a trend",
      changeValue: null,
      changePercentage: null,
      isCalculated: false,
    };
  }

  const ordered = sortObservationsChronologically(observations, "asc");
  const units = new Set(ordered.map((obs) => obs.unit));
  const periodTypes = new Set(ordered.map((obs) => obs.periodType));
  const methodologies = new Set(ordered.map((obs) => obs.methodology).filter(Boolean));

  if (units.size > 1 || periodTypes.size > 1 || methodologies.size > 1) {
    return {
      trend: "UNKNOWN",
      sufficientData: false,
      reason: "Cannot calculate trend across incompatible units, period types, or methodologies",
      changeValue: null,
      changePercentage: null,
      isCalculated: false,
    };
  }

  const previous = ordered[ordered.length - 2];
  const latest = ordered[ordered.length - 1];
  const changeValue = calculateAbsoluteChange(latest.value, previous.value);
  const changePercentage = calculatePercentageChange(latest.value, previous.value, {
    currentUnit: latest.unit,
    previousUnit: previous.unit,
  });

  let trend = "STABLE";
  if (changeValue > 0) trend = "INCREASING";
  else if (changeValue < 0) trend = "DECREASING";

  return {
    trend,
    sufficientData: true,
    latestValue: latest.value,
    previousValue: previous.value,
    latestPeriod: latest.periodLabel,
    previousPeriod: previous.periodLabel,
    changeValue,
    changePercentage,
    observationCount: ordered.length,
    isCalculated: true,
  };
}
