import mongoose from "mongoose";
import { buildDomainCategorySchema } from "../utils/domainSchemaFactory.js";

export const DEFAULT_ENVIRONMENT_CATEGORIES = [
  {
    name: "Air Quality",
    slug: "air-quality",
    description: "Ambient air quality monitoring, particulate matter tracking, and clean air initiatives.",
    icon: "wind",
    displayOrder: 1,
  },
  {
    name: "Water Resources",
    slug: "water-resources",
    description: "River basins, groundwater sustainability, watershed restoration, and water quality.",
    icon: "droplets",
    displayOrder: 2,
  },
  {
    name: "Forests & Biodiversity",
    slug: "forests-biodiversity",
    description: "Forest cover, wildlife habitats, wetlands, and ecological biodiversity.",
    icon: "trees",
    displayOrder: 3,
  },
  {
    name: "Climate Change",
    slug: "climate-change",
    description: "Climate adaptation, national climate commitments, and resilience planning.",
    icon: "thermometer",
    displayOrder: 4,
  },
  {
    name: "Renewable Energy",
    slug: "renewable-energy",
    description: "Clean energy transitions, solar/wind infrastructure, and decarbonization.",
    icon: "sun",
    displayOrder: 5,
  },
  {
    name: "Pollution Control",
    slug: "pollution-control",
    description: "Industrial effluent norms, noise/water/air pollution mitigation, and monitoring.",
    icon: "factory",
    displayOrder: 6,
  },
  {
    name: "Waste Management",
    slug: "waste-management",
    description: "Solid waste processing, circular economy, e-waste, and plastic management.",
    icon: "recycle",
    displayOrder: 7,
  },
  {
    name: "Conservation",
    slug: "conservation",
    description: "Protected areas, species recovery, coastal conservation, and soil preservation.",
    icon: "sprout",
    displayOrder: 8,
  },
  {
    name: "Sustainable Development",
    slug: "sustainable-development",
    description: "Resource efficiency, sustainable urban planning, and ecological balance.",
    icon: "leaf",
    displayOrder: 9,
  },
  {
    name: "Environmental Policies",
    slug: "environmental-policies",
    description: "Environmental regulations, clearances, and conservation governance frameworks.",
    icon: "scale",
    displayOrder: 10,
  },
];

const environmentCategorySchema = buildDomainCategorySchema("Environment");

const EnvironmentCategory =
  mongoose.models.EnvironmentCategory ||
  mongoose.model("EnvironmentCategory", environmentCategorySchema);

export default EnvironmentCategory;
