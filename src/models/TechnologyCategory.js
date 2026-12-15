import mongoose from "mongoose";

export const DEFAULT_TECHNOLOGY_CATEGORIES = [
  {
    name: "Space & Astronomy",
    slug: "space-astronomy",
    description: "ISRO missions, launch vehicles, satellites, planetary science, and space observation.",
    icon: "rocket",
    displayOrder: 1,
  },
  {
    name: "Artificial Intelligence",
    slug: "artificial-intelligence",
    description: "AI research, compute infrastructure, IndiaAI initiatives, and machine learning systems.",
    icon: "brain",
    displayOrder: 2,
  },
  {
    name: "Semiconductors & Electronics",
    slug: "semiconductors-electronics",
    description: "Chip design, semiconductor fabrication, OSAT/ATMP, and domestic electronics manufacturing.",
    icon: "cpu",
    displayOrder: 3,
  },
  {
    name: "Startups & Innovation",
    slug: "startups-innovation",
    description: "Deep-tech startups, incubators, patent ecosystems, and technology commercialization.",
    icon: "lightbulb",
    displayOrder: 4,
  },
  {
    name: "Research & Development",
    slug: "research-development",
    description: "National laboratories, basic science programmes, R&D fellowships, and scientific output.",
    icon: "flask-conical",
    displayOrder: 5,
  },
  {
    name: "Biotechnology",
    slug: "biotechnology",
    description: "Genomics, biomanufacturing, vaccine platforms, and bio-research infrastructure.",
    icon: "dna",
    displayOrder: 6,
  },
  {
    name: "Defence Technology",
    slug: "defence-technology",
    description: "Indigenous defence R&D, avionics, radar, and strategic systems engineering.",
    icon: "shield",
    displayOrder: 7,
  },
  {
    name: "Renewable & Clean Technology",
    slug: "renewable-clean-technology",
    description: "Solar photovoltaics, green hydrogen, energy storage, and grid modernization.",
    icon: "sun",
    displayOrder: 8,
  },
  {
    name: "Telecommunications",
    slug: "telecommunications",
    description: "Indigenous 5G/6G stacks, optical fibre networks, and satellite broadband infrastructure.",
    icon: "radio",
    displayOrder: 9,
  },
  {
    name: "Robotics & Automation",
    slug: "robotics-automation",
    description: "Industrial robotics, autonomous systems, drones, and mechatronics research.",
    icon: "bot",
    displayOrder: 10,
  },
  {
    name: "Quantum Technology",
    slug: "quantum-technology",
    description: "National Quantum Mission, quantum computing, communications, and sensing.",
    icon: "atom",
    displayOrder: 11,
  },
  {
    name: "Digital Infrastructure",
    slug: "digital-infrastructure",
    description: "Digital Public Infrastructure, supercomputing missions, cybersecurity, and open protocols.",
    icon: "server",
    displayOrder: 12,
  },
];

const technologyCategorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Technology category name is required"],
      trim: true,
      minlength: [2, "Category name must be at least 2 characters"],
      maxlength: [100, "Category name must not exceed 100 characters"],
    },
    slug: {
      type: String,
      required: [true, "Technology category slug is required"],
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, "Description must not exceed 500 characters"],
      default: "",
    },
    icon: {
      type: String,
      trim: true,
      maxlength: [60, "Icon name must not exceed 60 characters"],
      default: "cpu",
    },
    displayOrder: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

technologyCategorySchema.index({ slug: 1 }, { unique: true });
technologyCategorySchema.index({ isActive: 1, displayOrder: 1, name: 1 });

const TechnologyCategory =
  mongoose.models.TechnologyCategory ||
  mongoose.model("TechnologyCategory", technologyCategorySchema);

export default TechnologyCategory;
