import mongoose from "mongoose";
import Indicator from "../models/Indicator.js";
import IndicatorCategory from "../models/IndicatorCategory.js";
import IndicatorObservation from "../models/IndicatorObservation.js";
import { ApiError } from "../utils/apiResponse.js";
import { sortObservationsChronologically } from "../utils/indicatorCalculations.js";
import { getAvailableStatesFromDashboard } from "./dashboardService.js";

const PUBLIC_OBS_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";

export async function listAvailableStates() {
  return getAvailableStatesFromDashboard();
}

export async function getIndicatorsForState(stateCode, query = {}) {
  const activeCategories = await IndicatorCategory.find({ isActive: true }).select("_id").lean();
  const activeCatIds = activeCategories.map((c) => c._id);

  const activeIndicators = await Indicator.find({
    isActive: true,
    category: { $in: activeCatIds },
  })
    .select("_id name slug unit dataType category methodology")
    .populate({ path: "category", select: "name slug icon" })
    .lean();

  const indicatorMap = new Map(activeIndicators.map((i) => [String(i._id), i]));
  const filter = {
    verificationStatus: "VERIFIED",
    geographyLevel: { $in: ["STATE", "UNION_TERRITORY"] },
    stateCode: stateCode.toUpperCase(),
    indicator: { $in: activeIndicators.map((i) => i._id) },
  };
  if (query.year) filter.reportingYear = Number.parseInt(query.year, 10);
  if (query.periodType) filter.periodType = query.periodType;

  const observations = await IndicatorObservation.find(filter)
    .select(PUBLIC_OBS_PROJECTION)
    .sort({ reportingYear: -1, periodEnd: -1 })
    .lean();

  return observations.map((obs) => ({
    ...obs,
    indicator: indicatorMap.get(String(obs.indicator)) || null,
  }));
}

export async function compareStates({ indicator: indicatorRef, states, year, periodType, periodLabel }) {
  const indicatorQuery = mongoose.Types.ObjectId.isValid(indicatorRef)
    ? { _id: indicatorRef, isActive: true }
    : { slug: String(indicatorRef).trim().toLowerCase(), isActive: true };

  const indicator = await Indicator.findOne(indicatorQuery)
    .populate({ path: "category", select: "name slug icon isActive" })
    .lean();

  if (!indicator || !indicator.category || indicator.category.isActive === false) {
    throw new ApiError(404, "Indicator not found");
  }

  const stateCodes = [
    ...new Set(
      String(states)
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean)
    ),
  ];

  const allStateVerified = await IndicatorObservation.find({
    indicator: indicator._id,
    verificationStatus: "VERIFIED",
    geographyLevel: { $in: ["STATE", "UNION_TERRITORY"] },
  })
    .select(PUBLIC_OBS_PROJECTION)
    .lean();

  if (allStateVerified.length === 0) {
    throw new ApiError(404, "No verified state-level observations available for this indicator");
  }

  const ordered = sortObservationsChronologically(allStateVerified, "desc");
  const targetYear = year ? Number.parseInt(year, 10) : ordered[0].reportingYear;
  const targetPeriodType =
    periodType ||
    ordered.find((o) => o.reportingYear === targetYear)?.periodType ||
    ordered[0].periodType;

  const yearAndType = ordered.filter(
    (o) => o.reportingYear === targetYear && o.periodType === targetPeriodType
  );
  const targetPeriodLabel = periodLabel
    ? String(periodLabel).trim().replace(/\s+/g, " ")
    : yearAndType[0]?.periodLabel || "";

  const matchedForPeriod = yearAndType.filter(
    (o) => o.periodLabel === targetPeriodLabel && stateCodes.includes(o.stateCode)
  );

  const mismatchedUnits = matchedForPeriod.some((o) => o.unit !== indicator.unit);
  if (mismatchedUnits) {
    throw new ApiError(409, "Cannot compare observations with incompatible units");
  }

  const byCode = new Map(matchedForPeriod.map((o) => [o.stateCode, o]));

  const comparison = stateCodes.map((code) => {
    const obs = byCode.get(code);
    if (!obs) {
      return {
        stateCode: code,
        available: false,
        value: null,
        reason: "No verified observation for this reporting period",
      };
    }
    return {
      stateCode: obs.stateCode,
      state: obs.state,
      geographyLevel: obs.geographyLevel,
      available: true,
      value: obs.value,
      unit: obs.unit,
      periodLabel: obs.periodLabel,
      periodStart: obs.periodStart,
      periodEnd: obs.periodEnd,
      sourceName: obs.sourceName,
      sourceUrl: obs.sourceUrl,
      sourceOrganization: obs.sourceOrganization,
    };
  });

  return {
    indicator: {
      _id: indicator._id,
      name: indicator.name,
      slug: indicator.slug,
      unit: indicator.unit,
      dataType: indicator.dataType,
      methodology: indicator.methodology,
    },
    reportingYear: targetYear,
    periodType: targetPeriodType,
    periodLabel: targetPeriodLabel,
    states: comparison,
  };
}
