import {
  getVerifiedTradeSummary,
  listVerifiedTradePartners,
  listVerifiedTradeRecords,
} from "../services/tradeService.js";
import { sendSuccess } from "../utils/apiResponse.js";

export async function listTrade(req, res, next) {
  try {
    const data = await listVerifiedTradeRecords(req.query);
    return sendSuccess(res, data, "Trade records fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getTradeSummary(req, res, next) {
  try {
    const summary = await getVerifiedTradeSummary(req.query);
    return sendSuccess(res, summary, "Trade summary fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getTradePartners(_req, res, next) {
  try {
    const partners = await listVerifiedTradePartners();
    return sendSuccess(res, { partners }, "Trade partners fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}
