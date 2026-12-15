import mongoose from "mongoose";
import { buildDomainCategorySchema } from "../utils/domainSchemaFactory.js";

export const DEFAULT_HEALTHCARE_CATEGORIES = [
  {
    name: "Public Healthcare",
    slug: "public-healthcare",
    description: "Government health systems, public health delivery, and national institutions.",
    icon: "hospital",
    displayOrder: 1,
  },
  {
    name: "Private Healthcare",
    slug: "private-healthcare",
    description: "Private hospitals, clinics, and diagnostic facilities.",
    icon: "building",
    displayOrder: 2,
  },
  {
    name: "Primary Healthcare",
    slug: "primary-healthcare",
    description: "Primary health centres, sub-centres, and health and wellness clinics.",
    icon: "heart-pulse",
    displayOrder: 3,
  },
  {
    name: "Hospitals & Infrastructure",
    slug: "hospitals-infrastructure",
    description: "Hospital capacity, medical equipment, and public health infrastructure.",
    icon: "activity",
    displayOrder: 4,
  },
  {
    name: "Medical Education",
    slug: "medical-education",
    description: "Medical colleges, nursing training, and clinical teaching capacity.",
    icon: "stethoscope",
    displayOrder: 5,
  },
  {
    name: "Maternal & Child Health",
    slug: "maternal-child-health",
    description: "Maternal care, neonatal health, nutrition, and immunization programmes.",
    icon: "baby",
    displayOrder: 6,
  },
  {
    name: "Public Health Programmes",
    slug: "public-health-programmes",
    description: "Disease prevention, eradication drives, and public health missions.",
    icon: "shield-plus",
    displayOrder: 7,
  },
  {
    name: "Health Insurance",
    slug: "health-insurance",
    description: "Public health coverage and financial risk protection schemes.",
    icon: "shield-check",
    displayOrder: 8,
  },
  {
    name: "Medical Research",
    slug: "medical-research",
    description: "Biomedical research institutes, epidemiology, and clinical research infrastructure.",
    icon: "flask-conical",
    displayOrder: 9,
  },
  {
    name: "Rural & Urban Healthcare",
    slug: "rural-urban-healthcare",
    description: "Healthcare access, referral pathways, and regional healthcare distribution.",
    icon: "map-pin",
    displayOrder: 10,
  },
];

const healthcareCategorySchema = buildDomainCategorySchema("Healthcare");

const HealthcareCategory =
  mongoose.models.HealthcareCategory ||
  mongoose.model("HealthcareCategory", healthcareCategorySchema);

export default HealthcareCategory;
