import { initializeDomainCanonicalIndicators } from "./phase7IndicatorInitHelper.js";

export const EDUCATION_INDICATOR_CATEGORY_SLUGS = Object.freeze(["education"]);

export const SUPPORTED_EDUCATION_INDICATORS = Object.freeze([
  {
    name: "National Literacy Rate",
    slug: "literacy-rate",
    description: "Percentage of population aged 7 years and above able to read and write with understanding.",
    indicatorCategorySlug: "education",
    unit: "%",
    dataType: "PERCENTAGE",
  },
  {
    name: "Gross Enrolment Ratio (School Education)",
    slug: "gross-enrolment-ratio-school",
    description: "Total enrolment in school education expressed as a percentage of eligible official school-age population.",
    indicatorCategorySlug: "education",
    unit: "%",
    dataType: "PERCENTAGE",
  },
  {
    name: "Annual School Dropout Rate",
    slug: "school-dropout-rate",
    description: "Share of enrolled students leaving schooling across defined educational stages.",
    indicatorCategorySlug: "education",
    unit: "%",
    dataType: "PERCENTAGE",
  },
  {
    name: "Higher Education Gross Enrolment Ratio",
    slug: "higher-education-ger",
    description: "Gross enrolment ratio in higher education for age group 18–23 years.",
    indicatorCategorySlug: "education",
    unit: "%",
    dataType: "PERCENTAGE",
  },
  {
    name: "Pupil-Teacher Ratio",
    slug: "pupil-teacher-ratio",
    description: "Average number of students per teacher in recognized schools.",
    indicatorCategorySlug: "education",
    unit: "Ratio",
    dataType: "RATIO",
  },
  {
    name: "Public Education Expenditure (% of GDP)",
    slug: "public-education-expenditure-pct-gdp",
    description: "Combined central and state public expenditure on education as a share of GDP.",
    indicatorCategorySlug: "education",
    unit: "% of GDP",
    dataType: "PERCENTAGE",
  },
  {
    name: "Schools with Drinking Water Facility",
    slug: "schools-with-drinking-water-pct",
    description: "Percentage of recognized schools with functional drinking water access.",
    indicatorCategorySlug: "education",
    unit: "%",
    dataType: "PERCENTAGE",
  },
  {
    name: "Female Gross Enrolment Ratio (Higher Education)",
    slug: "female-gross-enrolment-ratio",
    description: "Higher education gross enrolment ratio among female students aged 18–23 years.",
    indicatorCategorySlug: "education",
    unit: "%",
    dataType: "PERCENTAGE",
  },
]);

export async function initializeEducationIndicators(adminUserId) {
  return initializeDomainCanonicalIndicators(
    SUPPORTED_EDUCATION_INDICATORS,
    EDUCATION_INDICATOR_CATEGORY_SLUGS,
    adminUserId
  );
}
