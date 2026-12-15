import Indicator from "../models/Indicator.js";
import IndicatorCategory from "../models/IndicatorCategory.js";
import { ApiError } from "../utils/apiResponse.js";

export async function initializeDomainCanonicalIndicators(
  definitions,
  requiredCategorySlugs,
  adminUserId
) {
  if (!adminUserId) {
    throw new ApiError(400, "Admin user ID is required to initialize indicator definitions");
  }

  const categories = await IndicatorCategory.find({
    slug: { $in: requiredCategorySlugs },
    isActive: true,
  }).lean();
  const catBySlug = new Map(categories.map((c) => [c.slug, c]));

  const results = { created: 0, existing: 0, indicators: [] };

  for (const def of definitions) {
    const targetCategory = catBySlug.get(def.indicatorCategorySlug);
    if (!targetCategory) {
      throw new ApiError(
        400,
        `Required Phase 4 indicator category '${def.indicatorCategorySlug}' is missing; seed indicator categories first`
      );
    }

    const existing = await Indicator.findOne({ slug: def.slug }).lean();
    if (existing) {
      results.existing += 1;
      results.indicators.push(existing);
      continue;
    }

    const created = await Indicator.create({
      name: def.name,
      slug: def.slug,
      description: def.description,
      category: targetCategory._id,
      unit: def.unit,
      dataType: def.dataType,
      geographyLevel: "NATIONAL",
      value: null,
      verificationStatus: "UNVERIFIED",
      createdBy: adminUserId,
      updatedBy: adminUserId,
    });
    results.created += 1;
    results.indicators.push(created.toObject());
  }

  return results;
}
