import mongoose from "mongoose";
import { buildDomainCategorySchema } from "../utils/domainSchemaFactory.js";

export const DEFAULT_EDUCATION_CATEGORIES = [
  {
    name: "School Education",
    slug: "school-education",
    description: "Primary, elementary, and secondary schooling systems and foundational learning.",
    icon: "book-open",
    displayOrder: 1,
  },
  {
    name: "Higher Education",
    slug: "higher-education",
    description: "Universities, colleges, degree programmes, and academic accreditation.",
    icon: "graduation-cap",
    displayOrder: 2,
  },
  {
    name: "Technical Education",
    slug: "technical-education",
    description: "Engineering, technology institutes, polytechnics, and specialized technical education.",
    icon: "cpu",
    displayOrder: 3,
  },
  {
    name: "Vocational Education",
    slug: "vocational-education",
    description: "Apprenticeships, industrial training institutes (ITIs), and trade education.",
    icon: "wrench",
    displayOrder: 4,
  },
  {
    name: "Digital Education",
    slug: "digital-education",
    description: "Public digital learning platforms, virtual classrooms, and open educational resources.",
    icon: "laptop",
    displayOrder: 5,
  },
  {
    name: "Skill Development",
    slug: "skill-development",
    description: "Workforce upskilling, youth employability, and certification missions.",
    icon: "briefcase",
    displayOrder: 6,
  },
  {
    name: "Literacy",
    slug: "literacy",
    description: "Adult literacy, foundational numeracy, and state-level literacy programmes.",
    icon: "file-text",
    displayOrder: 7,
  },
  {
    name: "Research & Academic Development",
    slug: "research-academic-development",
    description: "University research grants, fellowships, and academic institutional capacity.",
    icon: "microscope",
    displayOrder: 8,
  },
  {
    name: "Educational Infrastructure",
    slug: "educational-infrastructure",
    description: "School classrooms, laboratories, libraries, and campus connectivity.",
    icon: "building-2",
    displayOrder: 9,
  },
  {
    name: "Government Schemes",
    slug: "government-schemes",
    description: "Public scholarships, fellowships, mid-day meal, and access support schemes.",
    icon: "landmark",
    displayOrder: 10,
  },
];

const educationCategorySchema = buildDomainCategorySchema("Education");

const EducationCategory =
  mongoose.models.EducationCategory ||
  mongoose.model("EducationCategory", educationCategorySchema);

export default EducationCategory;
