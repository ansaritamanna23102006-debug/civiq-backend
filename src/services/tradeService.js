import TradeRecord from "../models/TradeRecord.js";
import { sortObservationsChronologically } from "../utils/indicatorCalculations.js";
import { calculateTradeBalance } from "../utils/tradeCalculations.js";

const PUBLIC_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function listVerifiedTradeRecords(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 15));
  const skip = (page - 1) * limit;

  const filter = { verificationStatus: "VERIFIED" };
  if (query.tradeType) filter.tradeType = query.tradeType;
  if (query.tradeCategory) filter.tradeCategory = query.tradeCategory;
  if (query.periodType) filter.periodType = query.periodType;
  if (query.partnerCountry) {
    filter.partnerCountry = new RegExp(`^${escapeRegex(query.partnerCountry.trim())}$`, "i");
  }
  if (query.productCategory) {
    filter.productCategory = new RegExp(escapeRegex(query.productCategory.trim()), "i");
  }
  if (query.fromYear || query.toYear) {
    filter.reportingYear = {};
    if (query.fromYear) filter.reportingYear.$gte = Number.parseInt(query.fromYear, 10);
    if (query.toYear) filter.reportingYear.$lte = Number.parseInt(query.toYear, 10);
  }

  const [records, total] = await Promise.all([
    TradeRecord.find(filter)
      .select(PUBLIC_PROJECTION)
      .populate({ path: "dataSource", select: "name organization website sourceType" })
      .sort({ reportingYear: -1, periodEnd: -1, partnerCountry: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    TradeRecord.countDocuments(filter),
  ]);

  return {
    records,
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

export async function getVerifiedTradeSummary(query = {}) {
  const filter = { verificationStatus: "VERIFIED" };
  if (query.tradeCategory) filter.tradeCategory = query.tradeCategory;
  if (query.partnerCountry) {
    filter.partnerCountry = new RegExp(`^${escapeRegex(query.partnerCountry.trim())}$`, "i");
  }
  if (query.periodType) filter.periodType = query.periodType;
  if (query.year) filter.reportingYear = Number.parseInt(query.year, 10);
  if (query.periodLabel) {
    filter.periodLabel = String(query.periodLabel).trim().replace(/\s+/g, " ");
  }

  const matched = await TradeRecord.find(filter).select(PUBLIC_PROJECTION).lean();
  if (matched.length === 0) {
    return calculateTradeBalance([]);
  }

  // If caller did not specify year/periodType/periodLabel, scope to the latest verified reporting period
  let scoped = matched;
  if (!query.year && !query.periodLabel) {
    const latest = sortObservationsChronologically(matched, "desc")[0];
    scoped = matched.filter(
      (r) =>
        r.reportingYear === latest.reportingYear &&
        r.periodType === latest.periodType &&
        r.periodLabel === latest.periodLabel
    );
  }

  return {
    ...calculateTradeBalance(scoped),
    recordCount: scoped.length,
    sources: [...new Set(scoped.map((r) => r.sourceUrl))],
  };
}

export async function listVerifiedTradePartners() {
  return TradeRecord.aggregate([
    { $match: { verificationStatus: "VERIFIED" } },
    {
      $group: {
        _id: "$partnerCountry",
        recordCount: { $sum: 1 },
        latestReportingYear: { $max: "$reportingYear" },
      },
    },
    {
      $project: {
        _id: 0,
        partnerCountry: "$_id",
        recordCount: 1,
        latestReportingYear: 1,
      },
    },
    { $sort: { partnerCountry: 1 } },
  ]);
}
