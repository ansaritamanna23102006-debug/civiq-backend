import { initializeDomainCanonicalIndicators } from "./phase7IndicatorInitHelper.js";

export const ENVIRONMENT_INDICATOR_CATEGORY_SLUGS = Object.freeze([
  "environment-climate",
  "energy",
]);

export const SUPPORTED_ENVIRONMENT_INDICATORS = Object.freeze([
  {
    name: "Total Forest Cover (% of Geographical Area)",
    slug: "forest-cover-pct-area",
    description: "Recorded forest cover as a percentage of total geographical area.",
    indicatorCategorySlug: "environment-climate",
    unit: "%",
    dataType: "PERCENTAGE",
  },
  {
    name: "Installed Renewable Energy Capacity",
    slug: "renewable-energy-capacity-gw",
    description: "Grid-connected renewable clean-technology generation capacity.",
    indicatorCategorySlug: "energy",
    unit: "GW",
    dataType: "NUMBER",
  },
  {
    name: "Annual Mean PM2.5 Concentration",
    slug: "annual-mean-pm25",
    description: "Population-weighted or station-reported fine particulate matter concentration.",
    indicatorCategorySlug: "environment-climate",
    unit: "ug/m3",
    dataType: "NUMBER",
  },
  {
    name: "CO2 Emissions per Capita",
    slug: "co2-emissions-per-capita",
    description: "Carbon dioxide emissions expressed in metric tonnes per capita.",
    indicatorCategorySlug: "environment-climate",
    unit: "Metric tonnes",
    dataType: "NUMBER",
  },
  {
    name: "Municipal Solid Waste Processed",
    slug: "municipal-waste-processed-pct",
    description: "Percentage of collected municipal solid waste scientifically processed.",
    indicatorCategorySlug: "environment-climate",
    unit: "%",
    dataType: "PERCENTAGE",
  },
  {
    name: "Monitored Water Quality Compliance",
    slug: "surface-water-quality-compliance-pct",
    description: "Share of monitored river/surface water stretches meeting designated quality criteria.",
    indicatorCategorySlug: "environment-climate",
    unit: "%",
    dataType: "PERCENTAGE",
  },
  {
    name: "Protected Area Network Coverage",
    slug: "protected-area-coverage-pct",
    description: "National parks, sanctuaries, and conservation reserves as share of geographical area.",
    indicatorCategorySlug: "environment-climate",
    unit: "%",
    dataType: "PERCENTAGE",
  },
  {
    name: "Stage of Groundwater Extraction",
    slug: "groundwater-extraction-stage-pct",
    description: "Annual groundwater extraction as a percentage of extractable groundwater resources.",
    indicatorCategorySlug: "environment-climate",
    unit: "%",
    dataType: "PERCENTAGE",
  },
]);

export async function initializeEnvironmentIndicators(adminUserId) {
  return initializeDomainCanonicalIndicators(
    SUPPORTED_ENVIRONMENT_INDICATORS,
    ENVIRONMENT_INDICATOR_CATEGORY_SLUGS,
    adminUserId
  );
}
