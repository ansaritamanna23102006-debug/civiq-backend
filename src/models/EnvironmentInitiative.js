import mongoose from "mongoose";
import { buildDomainInitiativeSchema } from "../utils/domainSchemaFactory.js";

export const ENVIRONMENT_INITIATIVE_TYPES = Object.freeze([
  "CONSERVATION",
  "CLIMATE_ACTION",
  "RENEWABLE_ENERGY",
  "POLLUTION_CONTROL",
  "FOREST_RESTORATION",
  "WATER_MANAGEMENT",
  "WASTE_MANAGEMENT",
  "BIODIVERSITY",
  "SUSTAINABILITY",
  "OTHER",
]);

export const ENVIRONMENT_INITIATIVE_STATUSES = Object.freeze([
  "ANNOUNCED",
  "ACTIVE",
  "COMPLETED",
  "ON_HOLD",
  "DISCONTINUED",
]);

const environmentInitiativeSchema = buildDomainInitiativeSchema({
  label: "Environment",
  categoryModel: "EnvironmentCategory",
  initiativeTypes: ENVIRONMENT_INITIATIVE_TYPES,
  statuses: ENVIRONMENT_INITIATIVE_STATUSES,
  extraFields: {
    geographicalScope: { type: String, trim: true, maxlength: [120, "Too long"], default: "" },
    affectedRegions: { type: [{ type: String, trim: true }], default: [] },
    environmentalFocus: { type: [{ type: String, trim: true }], default: [] },
  },
});

environmentInitiativeSchema.index({ geographicalScope: 1, affectedRegions: 1, verificationStatus: 1 });

const EnvironmentInitiative =
  mongoose.models.EnvironmentInitiative ||
  mongoose.model("EnvironmentInitiative", environmentInitiativeSchema);

export default EnvironmentInitiative;
