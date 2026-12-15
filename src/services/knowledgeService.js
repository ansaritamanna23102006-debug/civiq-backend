import ConstitutionProvision from "../models/ConstitutionProvision.js";
import GovernmentPolicy from "../models/GovernmentPolicy.js";
import HistoricalEvent, { HISTORICAL_PERIODS } from "../models/HistoricalEvent.js";
import Indicator from "../models/Indicator.js";
import Institution, { INSTITUTION_TYPES } from "../models/Institution.js";
import KnowledgeArticle from "../models/KnowledgeArticle.js";
import KnowledgeCategory, { DEFAULT_KNOWLEDGE_CATEGORIES } from "../models/KnowledgeCategory.js";
import ManifestoPromise from "../models/ManifestoPromise.js";
import News from "../models/News.js";
import RankingIndex from "../models/RankingIndex.js";
import { ApiError } from "../utils/apiResponse.js";

const PUBLIC_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";
const PUB_VERIFIED = { isActive: true, publicationStatus: "PUBLISHED", verificationStatus: "VERIFIED" };

function buildPagination(query = {}, defaultLimit = 12) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function filterVerifiedIds(docs, extraCheck = () => true) {
  return (docs || []).filter((d) => d && d.isActive !== false && d.verificationStatus === "VERIFIED" && extraCheck(d));
}

async function resolvePublicArticleRelations(article) {
  const [
    relArticles,
    relIndicators,
    relNews,
    relPolicies,
    relRankings,
    relPromises,
  ] = await Promise.all([
    article.relatedArticles?.length
      ? KnowledgeArticle.find({ _id: { $in: article.relatedArticles }, ...PUB_VERIFIED })
          .select("title slug summary contentType difficultyLevel readingTime")
          .lean()
      : [],
    article.relatedIndicators?.length
      ? Indicator.find({ _id: { $in: article.relatedIndicators }, isActive: true })
          .select("name slug unit dataType value trend reportingYear sourceName sourceUrl")
          .lean()
      : [],
    article.relatedNews?.length
      ? News.find({
          _id: { $in: article.relatedNews },
          status: "PUBLISHED",
          verificationStatus: "VERIFIED",
        })
          .select("title slug summary publishedAt sourceName sourceUrl")
          .lean()
      : [],
    article.relatedPolicies?.length
      ? GovernmentPolicy.find({
          _id: { $in: article.relatedPolicies },
          isActive: true,
          verificationStatus: "VERIFIED",
        })
          .select("title slug summary policyType policyStatus sourceName sourceUrl")
          .lean()
      : [],
    article.relatedRankings?.length
      ? RankingIndex.find({
          _id: { $in: article.relatedRankings },
          isActive: true,
          status: "PUBLISHED",
          verificationStatus: "VERIFIED",
        })
          .select("name slug publisher edition reportingYear rankingType geographicScope sourceUrl")
          .lean()
      : [],
    article.relatedPromises?.length
      ? ManifestoPromise.find({
          _id: { $in: article.relatedPromises },
          isActive: true,
          isArchived: false,
          verificationStatus: "VERIFIED",
        })
          .select("title slug category implementationStatus evidenceStatus sourceUrl")
          .lean()
      : [],
  ]);

  return {
    relatedArticles: relArticles,
    relatedIndicators: relIndicators,
    relatedNews: relNews,
    relatedPolicies: relPolicies,
    relatedRankings: relRankings,
    relatedPromises: relPromises,
  };
}

// ---------- Knowledge Hub ----------
export async function listPublicKnowledgeCategories() {
  const categories = await KnowledgeCategory.find({ isActive: true })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "parentCategory", select: "name slug isActive" })
    .sort({ displayOrder: 1, name: 1 })
    .lean();
  const counts = await KnowledgeArticle.aggregate([
    { $match: PUB_VERIFIED },
    { $group: { _id: "$category", articleCount: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.articleCount]));

  return {
    categories: categories
      .filter((c) => !c.parentCategory || c.parentCategory.isActive !== false)
      .map((c) => ({ ...c, articleCount: countMap.get(String(c._id)) || 0 })),
  };
}

export async function getPublicKnowledgeCategoryBySlug(slug) {
  const cat = await KnowledgeCategory.findOne({ slug: slug.toLowerCase(), isActive: true })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "parentCategory", select: "name slug isActive" })
    .lean();
  if (!cat || (cat.parentCategory && cat.parentCategory.isActive === false)) {
    throw new ApiError(404, "Knowledge category not found");
  }
  const [children, articles] = await Promise.all([
    KnowledgeCategory.find({ parentCategory: cat._id, isActive: true })
      .select("name slug description icon displayOrder")
      .sort({ displayOrder: 1, name: 1 })
      .lean(),
    KnowledgeArticle.find({ category: cat._id, ...PUB_VERIFIED })
      .select("title slug subtitle summary contentType difficultyLevel readingTime publishedAt")
      .sort({ publishedAt: -1 })
      .limit(20)
      .lean(),
  ]);
  return { category: cat, childCategories: children, articles, dataAvailable: articles.length > 0 };
}

export async function listPublicArticles(query = {}) {
  const { page, limit, skip } = buildPagination(query, 12);
  const activeCats = await KnowledgeCategory.find({ isActive: true }).select("_id").lean();
  const filter = { ...PUB_VERIFIED, category: { $in: activeCats.map((c) => c._id) } };

  if (query.category) {
    const cat = await KnowledgeCategory.findOne({ slug: query.category.trim().toLowerCase(), isActive: true })
      .select("_id")
      .lean();
    if (!cat) {
      return { articles: [], dataAvailable: false, pagination: { page, limit, total: 0, totalPages: 0 } };
    }
    filter.category = cat._id;
  }
  if (query.contentType) filter.contentType = query.contentType;
  if (query.difficultyLevel) filter.difficultyLevel = query.difficultyLevel;
  if (query.language) filter.language = query.language.trim().toLowerCase();
  if (query.tag) filter.tags = query.tag.trim().toLowerCase();
  if (query.stateCode) filter.relatedStates = query.stateCode.trim().toUpperCase();
  if (query.search || query.q) {
    const term = String(query.search || query.q).trim();
    if (term) {
      const rx = new RegExp(escapeRegex(term), "i");
      filter.$or = [{ title: rx }, { subtitle: rx }, { summary: rx }, { tags: rx }, { glossaryTerm: rx }];
    }
  }

  const sortOrder =
    query.sort === "oldest" ? { publishedAt: 1, _id: 1 } : { isFeatured: -1, publishedAt: -1, _id: 1 };
  const [articles, total] = await Promise.all([
    KnowledgeArticle.find(filter)
      .select("-content -versionHistory -createdBy -updatedBy -verifiedBy -__v")
      .populate({ path: "category", select: "name slug icon" })
      .populate({ path: "dataSources", select: "name organization website sourceType" })
      .sort(sortOrder)
      .skip(skip)
      .limit(limit)
      .lean(),
    KnowledgeArticle.countDocuments(filter),
  ]);

  return {
    articles,
    dataAvailable: total > 0,
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function getPublicKnowledgeOverview() {
  const [{ categories }, featured, recent] = await Promise.all([
    listPublicKnowledgeCategories(),
    getFeaturedKnowledge(),
    listPublicArticles({ limit: 6 }),
  ]);
  const dataAvailable = featured.articles.length > 0 || recent.articles.length > 0;
  return {
    categories,
    featuredArticles: featured.articles,
    recentArticles: recent.articles,
    dataAvailable,
  };
}

export async function getFeaturedKnowledge() {
  const activeCats = await KnowledgeCategory.find({ isActive: true }).select("_id").lean();
  const articles = await KnowledgeArticle.find({
    ...PUB_VERIFIED,
    isFeatured: true,
    category: { $in: activeCats.map((c) => c._id) },
  })
    .select("-content -versionHistory -createdBy -updatedBy -verifiedBy -__v")
    .populate({ path: "category", select: "name slug icon" })
    .sort({ publishedAt: -1 })
    .limit(10)
    .lean();
  return { articles, dataAvailable: articles.length > 0 };
}

export async function getGlossaryTerms(query = {}) {
  return listPublicArticles({ ...query, contentType: "GLOSSARY" });
}

export async function getPublicArticleBySlug(slug) {
  const article = await KnowledgeArticle.findOne({ slug: slug.toLowerCase(), ...PUB_VERIFIED })
    .select("-versionHistory -createdBy -updatedBy -verifiedBy -__v")
    .populate({ path: "category subCategory", select: "name slug icon isActive" })
    .populate({ path: "dataSources", select: "name organization website sourceType" })
    .lean();
  if (!article || !article.category || article.category.isActive === false) {
    throw new ApiError(404, "Knowledge article not found");
  }
  const relations = await resolvePublicArticleRelations(article);
  return {
    article: {
      ...article,
      ...relations,
    },
  };
}

export async function getPublicArticleRelated(slug) {
  const { article } = await getPublicArticleBySlug(slug);
  return {
    slug: article.slug,
    relatedArticles: article.relatedArticles,
    relatedIndicators: article.relatedIndicators,
    relatedNews: article.relatedNews,
    relatedPolicies: article.relatedPolicies,
    relatedRankings: article.relatedRankings,
    relatedPromises: article.relatedPromises,
    relatedStates: article.relatedStates || [],
  };
}

// ---------- Constitution ----------
export async function getConstitutionOverview() {
  const [totalPublished, partsCount, articlesCount, schedulesCount, repealedCount] = await Promise.all([
    ConstitutionProvision.countDocuments(PUB_VERIFIED),
    ConstitutionProvision.countDocuments({ ...PUB_VERIFIED, provisionType: "PART" }),
    ConstitutionProvision.countDocuments({ ...PUB_VERIFIED, provisionType: "ARTICLE" }),
    ConstitutionProvision.countDocuments({ ...PUB_VERIFIED, provisionType: "SCHEDULE" }),
    ConstitutionProvision.countDocuments({ ...PUB_VERIFIED, legalStatus: "REPEALED" }),
  ]);
  return {
    dataAvailable: totalPublished > 0,
    counts: { totalPublished, partsCount, articlesCount, schedulesCount, repealedCount },
    notice:
      "Official constitutional text (originalText) is strictly preserved separately from simplified explanations and historical amendment notes.",
  };
}

export async function listConstitutionParts() {
  const docs = await ConstitutionProvision.find({ ...PUB_VERIFIED, provisionType: "PART" })
    .select(PUBLIC_PROJECTION)
    .sort({ displayOrder: 1, partNumber: 1 })
    .lean();
  return { parts: docs, dataAvailable: docs.length > 0 };
}

export async function getConstitutionPart(partNumber) {
  const pNum = partNumber.trim().toUpperCase();
  const [partDoc, articles] = await Promise.all([
    ConstitutionProvision.findOne({ ...PUB_VERIFIED, provisionType: "PART", partNumber: pNum })
      .select(PUBLIC_PROJECTION)
      .lean(),
    ConstitutionProvision.find({ ...PUB_VERIFIED, partNumber: pNum, provisionType: { $ne: "PART" } })
      .select("-versionHistory -createdBy -updatedBy -verifiedBy -__v")
      .sort({ displayOrder: 1, articleNumber: 1 })
      .lean(),
  ]);
  if (!partDoc && articles.length === 0) {
    throw new ApiError(404, `Constitution Part ${pNum} has not been curated or is unavailable`);
  }
  return { part: partDoc, provisions: articles, dataAvailable: true };
}

export async function listConstitutionArticles(query = {}) {
  const { page, limit, skip } = buildPagination(query, 20);
  const filter = { ...PUB_VERIFIED, provisionType: { $in: ["ARTICLE", "CLAUSE", "SUB_CLAUSE"] } };
  if (query.partNumber) filter.partNumber = query.partNumber.trim().toUpperCase();
  if (query.legalStatus) filter.legalStatus = query.legalStatus.trim().toUpperCase();
  if (query.amendment) filter.amendmentReferences = query.amendment.trim();
  if (query.search || query.q) {
    const term = String(query.search || query.q).trim();
    if (term) {
      const rx = new RegExp(escapeRegex(term), "i");
      filter.$or = [{ articleNumber: rx }, { articleTitle: rx }, { originalText: rx }, { simplifiedExplanation: rx }];
    }
  }
  const [articles, total] = await Promise.all([
    ConstitutionProvision.find(filter)
      .select("-versionHistory -createdBy -updatedBy -verifiedBy -__v")
      .sort({ displayOrder: 1, articleNumber: 1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ConstitutionProvision.countDocuments(filter),
  ]);
  return {
    articles,
    dataAvailable: total > 0,
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function getConstitutionArticle(articleNumber) {
  const num = articleNumber.trim().toUpperCase();
  const provision = await ConstitutionProvision.findOne({ ...PUB_VERIFIED, articleNumber: num })
    .select("-versionHistory -createdBy -updatedBy -verifiedBy -__v")
    .populate({ path: "dataSources", select: "name organization website sourceType" })
    .populate({ path: "relatedInstitutions", select: "name slug shortName institutionType publicationStatus verificationStatus isActive" })
    .populate({ path: "relatedProvisions", select: "provisionType provisionKey articleNumber articleTitle legalStatus publicationStatus verificationStatus isActive" })
    .lean();
  if (!provision) {
    throw new ApiError(404, `Constitution Article ${num} is not curated or unavailable`);
  }
  return {
    provision: {
      ...provision,
      relatedInstitutions: filterVerifiedIds(
        provision.relatedInstitutions,
        (d) => d.publicationStatus === "PUBLISHED"
      ),
      relatedProvisions: filterVerifiedIds(
        provision.relatedProvisions,
        (d) => d.publicationStatus === "PUBLISHED"
      ),
    },
  };
}

export async function getConstitutionArticleHistory(articleNumber) {
  const num = articleNumber.trim().toUpperCase();
  const provision = await ConstitutionProvision.findOne({ ...PUB_VERIFIED, articleNumber: num })
    .select(
      "articleNumber articleTitle legalStatus commencementDate repealedDate repealingActReference amendmentHistory versionHistory sourceReferences"
    )
    .lean();
  if (!provision) {
    throw new ApiError(404, `Constitution Article ${num} is not curated or unavailable`);
  }
  const sanitizedVersions = (provision.versionHistory || []).map((v) => ({
    versionNumber: v.versionNumber,
    originalText: v.originalText,
    simplifiedExplanation: v.simplifiedExplanation,
    legalStatus: v.legalStatus,
    sourceReferences: v.sourceReferences || [],
    recordedAt: v.recordedAt,
  }));
  return {
    articleNumber: provision.articleNumber,
    articleTitle: provision.articleTitle,
    legalStatus: provision.legalStatus,
    commencementDate: provision.commencementDate,
    repealedDate: provision.repealedDate,
    repealingActReference: provision.repealingActReference,
    amendmentHistory: provision.amendmentHistory || [],
    versionHistory: sanitizedVersions,
    sourceReferences: provision.sourceReferences || [],
  };
}

export async function listConstitutionSchedules() {
  const schedules = await ConstitutionProvision.find({ ...PUB_VERIFIED, provisionType: "SCHEDULE" })
    .select(PUBLIC_PROJECTION)
    .sort({ displayOrder: 1, scheduleNumber: 1 })
    .lean();
  return { schedules, dataAvailable: schedules.length > 0 };
}

export async function getConstitutionSchedule(scheduleNumber) {
  const sNum = scheduleNumber.trim().toUpperCase();
  const schedule = await ConstitutionProvision.findOne({
    ...PUB_VERIFIED,
    provisionType: "SCHEDULE",
    scheduleNumber: sNum,
  })
    .select(PUBLIC_PROJECTION)
    .lean();
  if (!schedule) throw new ApiError(404, `Constitution Schedule ${sNum} is unavailable`);
  return { schedule };
}

export async function listConstitutionAmendments(query = {}) {
  const { page, limit, skip } = buildPagination(query, 20);
  const filter = {
    ...PUB_VERIFIED,
    $or: [{ provisionType: "AMENDMENT_ACT" }, { "amendmentHistory.0": { $exists: true } }],
  };
  const [provisions, total] = await Promise.all([
    ConstitutionProvision.find(filter)
      .select("provisionType provisionKey articleNumber articleTitle legalStatus amendmentHistory amendmentReferences sourceReferences")
      .sort({ displayOrder: 1, updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ConstitutionProvision.countDocuments(filter),
  ]);
  return {
    provisions,
    dataAvailable: total > 0,
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function searchConstitution(query = {}) {
  const { page, limit, skip } = buildPagination(query, 20);
  const filter = { ...PUB_VERIFIED };
  if (query.search || query.q) {
    const term = String(query.search || query.q).trim();
    if (term) {
      const rx = new RegExp(escapeRegex(term), "i");
      filter.$or = [
        { articleNumber: rx },
        { articleTitle: rx },
        { partTitle: rx },
        { scheduleTitle: rx },
        { originalText: rx },
        { simplifiedExplanation: rx },
      ];
    }
  }
  const [results, total] = await Promise.all([
    ConstitutionProvision.find(filter)
      .select("-versionHistory -createdBy -updatedBy -verifiedBy -__v")
      .sort({ displayOrder: 1, articleNumber: 1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ConstitutionProvision.countDocuments(filter),
  ]);
  return {
    results,
    dataAvailable: total > 0,
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

// ---------- History ----------
export async function listHistoricalPeriods() {
  const counts = await HistoricalEvent.aggregate([
    { $match: PUB_VERIFIED },
    { $group: { _id: "$period", count: { $sum: 1 } } },
  ]);
  const map = new Map(counts.map((c) => [c._id, c.count]));
  return {
    periods: HISTORICAL_PERIODS.map((p) => ({ period: p, eventCount: map.get(p) || 0 })),
  };
}

export async function listHistoricalEvents(query = {}) {
  const { page, limit, skip } = buildPagination(query, 20);
  const filter = { ...PUB_VERIFIED };
  if (query.period) filter.period = query.period;
  if (query.location) filter.location = new RegExp(escapeRegex(query.location.trim()), "i");
  if (query.fromYear !== undefined || query.toYear !== undefined) {
    filter.startYear = {};
    if (query.fromYear !== undefined) filter.startYear.$gte = Number(query.fromYear);
    if (query.toYear !== undefined) filter.startYear.$lte = Number(query.toYear);
  }
  if (query.search || query.q) {
    const term = String(query.search || query.q).trim();
    if (term) {
      const rx = new RegExp(escapeRegex(term), "i");
      filter.$or = [{ title: rx }, { description: rx }, { location: rx }, { relatedPeople: rx }];
    }
  }
  const [events, total] = await Promise.all([
    HistoricalEvent.find(filter)
      .select(PUBLIC_PROJECTION)
      .sort({ isDateUncertain: 1, startYear: 1, eventDate: 1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    HistoricalEvent.countDocuments(filter),
  ]);
  return {
    events,
    dataAvailable: total > 0,
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function getHistoryTimeline(query = {}) {
  const filter = { ...PUB_VERIFIED };
  if (query.period) filter.period = query.period;
  const [chronologicalEvents, uncertainDateEvents] = await Promise.all([
    HistoricalEvent.find({
      ...filter,
      isDateUncertain: false,
      datePrecision: { $ne: "UNCERTAIN" },
      startYear: { $ne: null },
    })
      .select(PUBLIC_PROJECTION)
      .sort({ startYear: 1, eventDate: 1, _id: 1 })
      .limit(100)
      .lean(),
    HistoricalEvent.find({
      ...filter,
      $or: [{ isDateUncertain: true }, { datePrecision: "UNCERTAIN" }, { startYear: null }],
    })
      .select(PUBLIC_PROJECTION)
      .sort({ period: 1, title: 1, _id: 1 })
      .limit(50)
      .lean(),
  ]);
  return {
    dataAvailable: chronologicalEvents.length > 0 || uncertainDateEvents.length > 0,
    chronologicalEvents,
    uncertainDateEvents,
    timelineNote:
      "Events with uncertain or undated chronology are returned separately rather than placed into an invented timeline sequence.",
  };
}

export async function getHistoryOverview() {
  const [{ periods }, timeline] = await Promise.all([listHistoricalPeriods(), getHistoryTimeline()]);
  return { periods, ...timeline };
}

export async function getHistoricalEventBySlug(slug) {
  const ev = await HistoricalEvent.findOne({ slug: slug.toLowerCase(), ...PUB_VERIFIED })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "dataSources", select: "name organization website sourceType" })
    .populate({ path: "relatedEvents", select: "title slug displayDateLabel period isDateUncertain publicationStatus verificationStatus isActive" })
    .populate({ path: "relatedInstitutions", select: "name slug shortName institutionType publicationStatus verificationStatus isActive" })
    .populate({ path: "relatedPoliticians", select: "fullName slug verificationStatus isActive" })
    .lean();
  if (!ev) throw new ApiError(404, "Historical event not found");

  return {
    event: {
      ...ev,
      relatedEvents: filterVerifiedIds(ev.relatedEvents, (d) => d.publicationStatus === "PUBLISHED"),
      relatedInstitutions: filterVerifiedIds(
        ev.relatedInstitutions,
        (d) => d.publicationStatus === "PUBLISHED"
      ),
      relatedPoliticians: (ev.relatedPoliticians || []).filter(
        (p) => p && p.isActive !== false && p.verificationStatus === "VERIFIED"
      ),
    },
  };
}

// ---------- Institutions ----------
export async function listInstitutionCategories() {
  const counts = await Institution.aggregate([
    { $match: PUB_VERIFIED },
    { $group: { _id: "$institutionType", count: { $sum: 1 } } },
  ]);
  const map = new Map(counts.map((c) => [c._id, c.count]));
  return {
    categories: INSTITUTION_TYPES.map((t) => ({ institutionType: t, count: map.get(t) || 0 })),
  };
}

export async function listPublicInstitutions(query = {}) {
  const { page, limit, skip } = buildPagination(query, 15);
  const filter = { ...PUB_VERIFIED };
  if (query.institutionType) filter.institutionType = query.institutionType;
  if (query.category) {
    const cat = await KnowledgeCategory.findOne({ slug: query.category.trim().toLowerCase(), isActive: true })
      .select("_id")
      .lean();
    if (!cat) {
      return { institutions: [], dataAvailable: false, pagination: { page, limit, total: 0, totalPages: 0 } };
    }
    filter.category = cat._id;
  }
  if (query.search || query.q) {
    const term = String(query.search || query.q).trim();
    if (term) {
      const rx = new RegExp(escapeRegex(term), "i");
      filter.$or = [{ name: rx }, { shortName: rx }, { description: rx }, { legalBasis: rx }];
    }
  }
  const [institutions, total] = await Promise.all([
    Institution.find(filter)
      .select(PUBLIC_PROJECTION)
      .populate({ path: "category", select: "name slug" })
      .sort({ name: 1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Institution.countDocuments(filter),
  ]);
  return {
    institutions,
    dataAvailable: total > 0,
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function getPublicInstitutionBySlug(slug) {
  const inst = await Institution.findOne({ slug: slug.toLowerCase(), ...PUB_VERIFIED })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "category", select: "name slug isActive" })
    .populate({ path: "parentInstitution", select: "name slug shortName publicationStatus verificationStatus isActive" })
    .populate({ path: "dataSources", select: "name organization website sourceType" })
    .populate({ path: "relatedArticles", select: "title slug summary contentType publicationStatus verificationStatus isActive" })
    .populate({ path: "relatedPolicies", select: "title slug summary policyType policyStatus verificationStatus isActive" })
    .lean();
  if (!inst) throw new ApiError(404, "Institution profile not found");
  const parentOk =
    inst.parentInstitution &&
    inst.parentInstitution.isActive !== false &&
    inst.parentInstitution.publicationStatus === "PUBLISHED" &&
    inst.parentInstitution.verificationStatus === "VERIFIED";

  return {
    institution: {
      ...inst,
      parentInstitution: parentOk ? inst.parentInstitution : null,
      relatedArticles: filterVerifiedIds(
        inst.relatedArticles,
        (d) => d.publicationStatus === "PUBLISHED"
      ),
      relatedPolicies: filterVerifiedIds(inst.relatedPolicies),
    },
  };
}

export async function getPublicInstitutionRelated(slug) {
  const { institution } = await getPublicInstitutionBySlug(slug);
  const [childInstitutions, relatedEvents] = await Promise.all([
    Institution.find({ parentInstitution: institution._id, ...PUB_VERIFIED })
      .select("name slug shortName institutionType")
      .lean(),
    HistoricalEvent.find({ relatedInstitutions: institution._id, ...PUB_VERIFIED })
      .select("title slug displayDateLabel period")
      .lean(),
  ]);
  return {
    slug: institution.slug,
    relatedArticles: institution.relatedArticles,
    relatedPolicies: institution.relatedPolicies,
    childInstitutions,
    relatedEvents,
  };
}

export async function seedKnowledgeReference() {
  const ops = DEFAULT_KNOWLEDGE_CATEGORIES.map((c) => ({
    updateOne: {
      filter: { slug: c.slug },
      update: { $setOnInsert: { ...c, isActive: true } },
      upsert: true,
    },
  }));
  let categoriesSeeded = 0;
  if (ops.length > 0) {
    const bulkRes = await KnowledgeCategory.bulkWrite(ops);
    categoriesSeeded = bulkRes.upsertedCount || 0;
  }
  const [categories, articles, constitutionProvisions, historicalEvents, institutions] =
    await Promise.all([
      KnowledgeCategory.countDocuments({ isActive: true }),
      KnowledgeArticle.countDocuments(),
      ConstitutionProvision.countDocuments(),
      HistoricalEvent.countDocuments(),
      Institution.countDocuments(),
    ]);
  return {
    categoriesSeeded,
    syntheticDataSeeded: false,
    existingCounts: { categories, articles, constitutionProvisions, historicalEvents, institutions },
  };
}
