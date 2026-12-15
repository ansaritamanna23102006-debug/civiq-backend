import mongoose from "mongoose";

export const DEFAULT_INDUSTRY_SECTORS = [
  {
    name: "Agriculture",
    slug: "agriculture",
    description: "Crop production, horticulture, dairy, and allied rural livelihoods.",
    overview: "Core primary sector supporting rural employment and national food security.",
  },
  {
    name: "Manufacturing",
    slug: "manufacturing",
    description: "Industrial goods, electronics, machinery, and factory production.",
    overview: "Secondary sector driving domestic value addition and export competitiveness.",
  },
  {
    name: "Information Technology",
    slug: "information-technology",
    description: "Software services, IT consulting, cloud, and digital public infrastructure.",
    overview: "Export-oriented services sector anchored across major technology hubs.",
  },
  {
    name: "Banking & Financial Services",
    slug: "banking-financial-services",
    description: "Commercial banking, NBFCs, insurance, payments, and capital markets.",
    overview: "Regulated financial intermediation supporting credit and inclusion.",
  },
  {
    name: "Pharmaceuticals",
    slug: "pharmaceuticals",
    description: "Generic medicines, vaccines, APIs, and biotechnology manufacturing.",
    overview: "Major supplier of affordable formulations and vaccines globally.",
  },
  {
    name: "Automobile",
    slug: "automobile",
    description: "Passenger vehicles, commercial fleets, two-wheelers, EVs, and components.",
    overview: "Integrated domestic manufacturing and auto-ancillary supply chain.",
  },
  {
    name: "Textile",
    slug: "textile",
    description: "Cotton, yarn, apparel, technical textiles, and handloom crafts.",
    overview: "Labour-intensive manufacturing and export-generating sector.",
  },
  {
    name: "Energy",
    slug: "energy",
    description: "Power generation, transmission grids, fuels, and energy storage.",
    overview: "Foundational infrastructure powering industry and households.",
  },
  {
    name: "Construction",
    slug: "construction",
    description: "Civil engineering, highways, housing, and urban infrastructure.",
    overview: "Key driver of capital formation and employment generation.",
  },
  {
    name: "Telecommunications",
    slug: "telecommunications",
    description: "Mobile networks, fiber broadband, spectrum, and digital connectivity.",
    overview: "Enabler of nationwide mobile internet and digital services.",
  },
  {
    name: "Tourism",
    slug: "tourism",
    description: "Domestic travel, hospitality, heritage circuits, and medical tourism.",
    overview: "Service sector supporting regional employment and cultural conservation.",
  },
  {
    name: "Logistics",
    slug: "logistics",
    description: "Freight corridors, warehousing, ports, aviation cargo, and supply chains.",
    overview: "Multi-modal movement of goods reducing domestic trade friction.",
  },
  {
    name: "Retail",
    slug: "retail",
    description: "Organized retail, kirana commerce, e-commerce, and consumer distribution.",
    overview: "Large domestic consumption distribution network across urban and rural India.",
  },
  {
    name: "Renewable Energy",
    slug: "renewable-energy",
    description: "Solar, wind, hydro, green hydrogen, and grid decarbonization.",
    overview: "Fast-expanding clean energy capacity supporting climate commitments.",
  },
];

const industrySectorSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Sector name is required"],
      trim: true,
      minlength: [2, "Sector name must be at least 2 characters"],
      maxlength: [100, "Sector name must not exceed 100 characters"],
    },
    slug: {
      type: String,
      required: [true, "Sector slug is required"],
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      required: [true, "Sector description is required"],
      trim: true,
      maxlength: [600, "Description must not exceed 600 characters"],
    },
    overview: { type: String, trim: true, default: "" },
    importance: { type: String, trim: true, default: "" },
    keyActivities: { type: [{ type: String, trim: true }], default: [] },
    majorSubsectors: { type: [{ type: String, trim: true }], default: [] },
    challenges: { type: [{ type: String, trim: true }], default: [] },
    opportunities: { type: [{ type: String, trim: true }], default: [] },
    governmentInitiatives: { type: [{ type: String, trim: true }], default: [] },
    relatedIndicatorSlugs: { type: [{ type: String, trim: true, lowercase: true }], default: [] },
    relatedTopics: { type: [{ type: String, trim: true }], default: [] },
    image: { type: String, trim: true, default: "" },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

industrySectorSchema.index({ slug: 1 }, { unique: true });
industrySectorSchema.index({ isActive: 1, name: 1 });
industrySectorSchema.index(
  { name: "text", description: "text", overview: "text", relatedTopics: "text" },
  { name: "industry_sector_search_idx" }
);

const IndustrySector =
  mongoose.models.IndustrySector || mongoose.model("IndustrySector", industrySectorSchema);

export default IndustrySector;
