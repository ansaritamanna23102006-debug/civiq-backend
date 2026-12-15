import { initializeDomainCanonicalIndicators } from "./phase7IndicatorInitHelper.js";

export const HEALTHCARE_INDICATOR_CATEGORY_SLUGS = Object.freeze(["healthcare"]);

export const SUPPORTED_HEALTHCARE_INDICATORS = Object.freeze([
  {
    name: "Life Expectancy at Birth",
    slug: "life-expectancy-at-birth",
    description: "Average number of years a newborn infant would expect to live under prevailing mortality rates.",
    indicatorCategorySlug: "healthcare",
    unit: "Years",
    dataType: "NUMBER",
  },
  {
    name: "Infant Mortality Rate (IMR)",
    slug: "infant-mortality-rate",
    description: "Number of infant deaths before age one per 1,000 live births.",
    indicatorCategorySlug: "healthcare",
    unit: "Per 1,000 live births",
    dataType: "NUMBER",
  },
  {
    name: "Maternal Mortality Ratio (MMR)",
    slug: "maternal-mortality-ratio",
    description: "Maternal deaths per 100,000 live births.",
    indicatorCategorySlug: "healthcare",
    unit: "Per 100,000 live births",
    dataType: "NUMBER",
  },
  {
    name: "Full Child Immunization Coverage",
    slug: "child-immunization-coverage-pct",
    description: "Percentage of children receiving recommended full basic vaccinations.",
    indicatorCategorySlug: "healthcare",
    unit: "%",
    dataType: "PERCENTAGE",
  },
  {
    name: "Hospital Beds Availability",
    slug: "hospital-beds-per-1000",
    description: "Public/total hospital bed availability per 1,000 population where reported.",
    indicatorCategorySlug: "healthcare",
    unit: "Per 1,000 population",
    dataType: "NUMBER",
  },
  {
    name: "Registered Doctors Availability",
    slug: "doctors-per-10000",
    description: "Medical doctors available per 10,000 population where officially recorded.",
    indicatorCategorySlug: "healthcare",
    unit: "Per 10,000 population",
    dataType: "NUMBER",
  },
  {
    name: "Public Healthcare Expenditure (% of GDP)",
    slug: "public-health-expenditure-pct-gdp",
    description: "Government health expenditure expressed as a percentage of GDP.",
    indicatorCategorySlug: "healthcare",
    unit: "% of GDP",
    dataType: "PERCENTAGE",
  },
  {
    name: "Health Insurance Coverage",
    slug: "health-insurance-coverage-pct",
    description: "Percentage of households or individuals covered by a health insurance or assurance scheme.",
    indicatorCategorySlug: "healthcare",
    unit: "%",
    dataType: "PERCENTAGE",
  },
]);

export async function initializeHealthcareIndicators(adminUserId) {
  return initializeDomainCanonicalIndicators(
    SUPPORTED_HEALTHCARE_INDICATORS,
    HEALTHCARE_INDICATOR_CATEGORY_SLUGS,
    adminUserId
  );
}
