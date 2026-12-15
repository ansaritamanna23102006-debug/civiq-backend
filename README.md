# CIVIQ Backend — Phases 1–12

Foundation infrastructure, authentication, user management, News & Current Affairs, India Dashboard & Indicators, Economy & Business, Science & Technology, Education, Healthcare & Environment, Politics & Governance, Manifesto Management & Fact-Checking, Rankings & Comparisons, Knowledge Hub & India Map, and final production integration, security hardening, and deployment readiness for the **CIVIQ** (India Awareness and Intelligence Platform) backend API.

> **Editorial, Statistical & Financial Disclaimer**: CIVIQ provides original civic explanations, verified statistical indicators with primary source attribution, and factual business/trade records for public awareness and educational context only. CIVIQ never fabricates statistics or valuations, never copies external copyrighted articles, and does **not** offer financial, investment, tax, or stock recommendations.

## Technology Stack

- **Runtime**: Node.js (ES Modules)
- **Framework**: Express.js
- **Database & ODM**: MongoDB with Mongoose
- **Authentication & Security**: bcrypt, jsonwebtoken, Helmet, CORS, express-rate-limit, Morgan
- **Configuration**: dotenv
- **Tooling**: Nodemon, ESLint, Node Test Runner + Supertest

## Folder Structure

```text
backend/
├── src/
│   ├── config/
│   │   ├── db.js
│   │   ├── env.js
│   │   └── cors.js
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── newsAdminController.js
│   │   ├── newsCategoryController.js
│   │   ├── newsController.js
│   │   └── userController.js
│   ├── middlewares/
│   │   ├── authMiddleware.js
│   │   ├── errorMiddleware.js
│   │   ├── notFoundMiddleware.js
│   │   └── roleMiddleware.js
│   ├── models/
│   │   ├── News.js
│   │   ├── NewsCategory.js
│   │   └── User.js
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── healthRoutes.js
│   │   ├── newsAdminRoutes.js
│   │   ├── newsCategoryRoutes.js
│   │   ├── newsRoutes.js
│   │   └── userRoutes.js
│   ├── services/
│   │   ├── authService.js
│   │   ├── newsAdminService.js
│   │   ├── newsCategoryService.js
│   │   ├── newsService.js
│   │   └── userService.js
│   ├── utils/
│   │   ├── apiResponse.js
│   │   ├── logger.js
│   │   ├── slugUtils.js
│   │   └── tokenUtils.js
│   ├── validators/
│   │   └── authValidator.js
│   │   └── newsValidator.js
│   ├── app.js
│   └── server.js
├── tests/
│   ├── auth.test.js
│   ├── health.test.js
│   ├── news.test.js
│   ├── newsAdmin.test.js
│   ├── newsCategory.test.js
│   └── user.test.js
├── .env.example
├── .gitignore
├── eslint.config.js
├── package.json
└── README.md
```

## Installation & Environment Setup

```bash
npm install
cp .env.example .env
npm run seed:categories
```

Generate a secure `JWT_ACCESS_SECRET` (at least 32 bytes / 64 hex characters):

```bash
node -e "import('node:crypto').then(c => console.log(c.randomBytes(32).toString('hex')))"
```

Required environment variables:

| Variable | Description | Example |
| --- | --- | --- |
| `PORT` | HTTP server port | `5000` |
| `NODE_ENV` | `development`, `production`, or `test` | `development` |
| `MONGODB_URI` | MongoDB connection string | `mongodb://127.0.0.1:27017/civiq` |
| `CLIENT_URL` | Allowed frontend origin(s), comma-separated (no `*` in production) | `http://localhost:3000` |
| `API_PREFIX` | Base API route prefix | `/api/v1` |
| `JWT_ACCESS_SECRET` | Cryptographically random secret (`>= 32` bytes / `64` hex chars) | `replace_with_a_64_char_random_hex_secret...` |
| `JWT_ACCESS_EXPIRES_IN` | Access token lifetime | `15m` |
| `BCRYPT_SALT_ROUNDS` | Bcrypt work factor (`4`–`15`) | `12` |

## Commands

- **Development**: `npm run dev`
- **Production**: `npm start`
- **Seed Categories**: `npm run seed:categories` (idempotently seeds the 14 default `NewsCategory` records)
- **Seed Indicator Categories & Sources**: `npm run seed:indicators` (idempotently seeds the 12 `IndicatorCategory` domains and 5 default `DataSource` institutions; does NOT seed fictional observations)
- **Seed Economy Categories & Sectors**: `npm run seed:economy` (idempotently seeds the 12 `EconomyCategory` records and 14 `IndustrySector` profiles; does NOT seed fictional statistics, trade values, or company financials)
- **Seed Technology Categories**: `npm run seed:technology` (idempotently seeds the 12 `TechnologyCategory` domains; does NOT seed fictional organizations, missions, or statistics)
- **Seed Phase 7 Categories**: `npm run seed:education`, `npm run seed:healthcare`, `npm run seed:environment` (idempotently seed 10 categories each; zero fictional institutions, schemes, or statistics)
- **Seed Phase 8 Politics Reference**: `npm run seed:politics` (safe non-fabricating reference check; does not insert unverified parties, politicians, election results, parliamentary records, or policies)
- **Seed Phase 9 Manifesto Reference**: `npm run seed:manifestos` (safe non-fabricating reference check; reports collection counts without inserting synthetic manifestos, promises, evidence, or fact-checks)
- **Tests**: `npm test` (requires local MongoDB for Phase 2–9 integration suites)
- **Linting**: `npm run lint`

## Phase 2: Authentication & User Management

- **Password hashing**: `bcrypt` hashes passwords in the `User` pre-save hook (`BCRYPT_SALT_ROUNDS`, default `12`). Passwords require at least `8` characters and at most `72` UTF-8 bytes and are excluded from queries and JSON serialization.
- **Roles**: `USER` (assigned on public registration) and `ADMIN` (enforced via `roleMiddleware`).
- **JWT & Logout**: Access tokens carry `{ sub, role, jti, issuedAtMs }`. `POST /api/v1/auth/logout` persists `{ jti, userId, expiresAt }` in MongoDB (`RevokedToken` TTL collection). Password changes revoke the active `jti` and reject tokens issued prior to `passwordChangedAt`.
- **Rate limiting**: `apiLimiter` (`100` req / `15` min) skips `/auth/login` and `/auth/register`, which use `authRateLimiter` (`10` req / `15` min).

## Phase 3: News & Current Affairs Module

### Data Models
- **`NewsCategory` (`src/models/NewsCategory.js`)**: `name`, `slug` (unique), `description`, `icon`, `isActive`, `createdAt`, `updatedAt`. Default 14 seeded categories: National News, International News, Business & Economy, Science & Technology, Education, Healthcare, Environment & Climate, Agriculture, Defence & Security, Infrastructure, Sports, Social Issues, Government Policies & Schemes, Space & Research.
- **`News` (`src/models/News.js`)**:
  - Basic: `title`, `slug` (unique), `summary`, `content`, `featuredImage`, `imageAltText`
  - Classification: `category` (`NewsCategory` ref), `tags`, `region` (`India` | `International` | `State` | `Local`), `state`
  - Publishing: `status` (`DRAFT` | `PUBLISHED` | `ARCHIVED`), `isFeatured`, `publishedAt`, `createdBy`, `updatedBy`
  - Source attribution: `sourceName`, `sourceUrl`, `originalPublishedAt`, `verifiedAt`, `verifiedBy`, `verificationStatus` (`UNVERIFIED` | `PENDING` | `VERIFIED` | `DISPUTED`), `additionalSources`
  - Context: `background`, `whyItMatters`, `whoIsAffected`, `keyTakeaways`, `importantFacts`, `relatedTopics`
  - SEO & timestamps: `metaTitle`, `metaDescription`, `createdAt`, `updatedAt`

### Search, Filtering & Pagination
- `GET /api/v1/news` uses a MongoDB compound text index (`news_search_text_idx` across `title`, `summary`, `content`, `tags`) for `search` (`1`–`100` chars) to avoid full regex scans, plus indexed filters for `category` (slug or ObjectId), `tag`, `region`, `state`, `fromDate`, `toDate`, `featured`, `sortBy` (`publishedAt`, `createdAt`, `title`), `sortOrder`, `page`, and `limit` (`1`–`50`, default `10`).
- Only `PUBLISHED` articles inside active categories are returned publicly; `createdBy`, `updatedBy`, and `verifiedBy` are stripped from public responses.

### Publishing & Verification Workflows
- **Publishing**: New articles created via `POST /api/v1/admin/news` always start as `DRAFT` with `verificationStatus: "UNVERIFIED"`. `PATCH /api/v1/admin/news/:id/publish` validates required fields including `sourceName` and a valid `http(s)` `sourceUrl`, transitions `status` to `PUBLISHED`, sets `publishedAt` (preserving original `publishedAt` on restoration), and transitions `UNVERIFIED` to `PENDING` (never automatically `VERIFIED`).
- **Verification**: Only `ADMIN` users can call `PATCH /api/v1/admin/news/:id/verify` (`UNVERIFIED` | `PENDING` | `VERIFIED` | `DISPUTED`), recording `verifiedAt` and `verifiedBy` when `VERIFIED` or `DISPUTED`. Substantive edits to a published article's content or source attribution automatically reset `verificationStatus` to `PENDING` and clear `verifiedAt`/`verifiedBy`.
- **Deletion**: `DELETE /api/v1/admin/news/:id` archives `PUBLISHED` articles (soft delete) and permanently removes `DRAFT`/`ARCHIVED` articles. Categories referenced by any article cannot be deleted (`409`).

### Public Endpoints
- `GET /api/v1/news` — List published articles with filters & pagination
- `GET /api/v1/news/featured` — Featured published articles
- `GET /api/v1/news/latest` — Latest published articles
- `GET /api/v1/news/categories` — Active categories with published article counts
- `GET /api/v1/news/categories/:slug` — Published articles in category
- `GET /api/v1/news/:slug` — Full published article details
- `GET /api/v1/news/:slug/related` — Related published articles
- `GET /api/v1/categories` / `GET /api/v1/categories/:slug` — Active categories

**Example `GET /api/v1/news` response:**
```json
{
  "success": true,
  "message": "News articles fetched successfully",
  "data": {
    "articles": [],
    "pagination": { "page": 1, "limit": 10, "total": 0, "totalPages": 0 }
  },
  "timestamp": "2026-12-15T10:30:00.000Z"
}
```

### Admin Endpoints (`Bearer <ADMIN_TOKEN>` required)
- `GET /api/v1/admin/news` — List all drafts, published, and archived articles
- `POST /api/v1/admin/news` — Create draft article
- `PATCH /api/v1/admin/news/:id` — Update allowed article fields
- `PATCH /api/v1/admin/news/:id/publish` — Publish validated article
- `PATCH /api/v1/admin/news/:id/verify` — Update `verificationStatus`
- `PATCH /api/v1/admin/news/:id/archive` — Archive article
- `DELETE /api/v1/admin/news/:id` — Archive published article or delete draft
- `POST /api/v1/categories`, `PATCH /api/v1/categories/:id`, `DELETE /api/v1/categories/:id` — Manage categories

## Phase 4: India Dashboard & Indicators

> **Statistical Integrity Principle**: CIVIQ never invents statistics, rankings, growth rates, or reporting periods. Note that the **latest available verified observation** for an indicator is not necessarily a current-year statistic—always inspect `reportingYear`, `periodLabel`, `periodStart`, and `periodEnd`.

### Indicator vs. Observation Architecture
- **`Indicator` (`src/models/Indicator.js`)**: Canonical indicator definition (`name`, `slug`, `unit`, `dataType`, `methodology`, `limitations`, `category`, `isFeatured`, `isActive`) plus a synchronized snapshot of the latest **verified** national observation (`value`, `previousValue`, `changeValue`, `changePercentage`, `trend`, `reportingYear`, `periodLabel`, `sourceName`, `sourceUrl`, `verifiedAt`).
- **`IndicatorObservation` (`src/models/IndicatorObservation.js`)**: Historical time-series and geographic observations (`NATIONAL`, `STATE`, `UNION_TERRITORY`) with unique compound index `{ indicator, geographyLevel, stateCode, reportingYear, periodType, periodLabel }` preventing duplicate period entries while preserving full historical records.
- **`IndicatorCategory` (`src/models/IndicatorCategory.js`)**: 12 seeded domains (`Population & Demographics`, `Economy & GDP`, `Employment & Labour`, `Education`, `Healthcare`, `Infrastructure`, `Agriculture`, `Environment & Climate`, `Energy`, `Technology & Innovation`, `Social Development`, `International Position`).
- **`DataSource` (`src/models/DataSource.js`)**: Statistical institutions (`name`, `organization`, `website`, `sourceType`, `country`, `reliabilityNotes`); sources referenced by observations cannot be deleted (`409`).

### Verification & Calculation Rules
- Observations start as `UNVERIFIED` and require `ADMIN` review via `PATCH /api/v1/admin/observations/:id/verify` (recording `verifiedBy` and `verifiedAt`) before appearing on public endpoints. Substantive edits to a verified observation reset `verificationStatus` to `PENDING` and refresh the parent indicator snapshot.
- **Calculations (`src/utils/indicatorCalculations.js`)**:
  - `changeValue` = `current - previous` (when both are finite numbers).
  - `changePercentage` = `((current - previous) / Math.abs(previous)) * 100` (returns `null` when `previous === 0` or units differ).
  - `trend` requires **at least 2** verified observations sharing identical `unit` and `periodType` (`INCREASING`, `DECREASING`, `STABLE`, or `UNKNOWN`).
  - `isCalculatedChange` distinguishes derived deltas from source-reported changes.

### Public Dashboard, Indicator & State Endpoints
- **Dashboard (`/api/v1/dashboard`)**: `GET /overview`, `GET /summary`, `GET /highlights`, `GET /trends`, `GET /categories`, `GET /recent-updates`, `GET /states`
- **Indicators (`/api/v1/indicators`)**: `GET /` (`page`, `limit`, `search`, `category`, `geographyLevel`, `state`, `year`, `periodType`, `dataType`, `sortBy`, `sortOrder`), `GET /categories`, `GET /categories/:slug`, `GET /:slug`, `GET /:slug/history`, `GET /:slug/states`, `GET /:slug/compare`
- **States (`/api/v1/states`)**: `GET /`, `GET /:stateCode/indicators`, `GET /compare?indicator=&states=MH,KA&year=&periodType=`

### Admin Indicator Endpoints (`Bearer <ADMIN_TOKEN>` required)
- `GET /api/v1/admin/indicators`, `POST /api/v1/admin/indicators`, `PATCH /api/v1/admin/indicators/:id`, `PATCH /api/v1/admin/indicators/:id/feature`
- `GET /api/v1/admin/observations`, `POST /api/v1/admin/indicators/:id/observations`, `PATCH /api/v1/admin/observations/:id`, `PATCH /api/v1/admin/observations/:id/verify`
- `GET /api/v1/admin/data-sources`, `POST /api/v1/admin/data-sources`, `PATCH /api/v1/admin/data-sources/:id`, `DELETE /api/v1/admin/data-sources/:id`

### Adding Real Verified Data
1. Seed categories and institutions with `npm run seed:indicators`.
2. Create an indicator definition via `POST /api/v1/admin/indicators`.
3. Add historical observations with primary `sourceName` and `sourceUrl` via `POST /api/v1/admin/indicators/:id/observations`.
4. Verify each observation after reviewing the original source via `PATCH /api/v1/admin/observations/:id/verify` (`{ "verificationStatus": "VERIFIED" }`).

## Phase 5: Economy & Business Module

### Reuse of Phase 4 Indicator Infrastructure
All quantitative economic series (GDP, CPI inflation, RBI repo rate, fiscal deficit, unemployment rate, FDI inflows) reuse Phase 4's `Indicator`, `IndicatorObservation`, `IndicatorCategory`, `DataSource`, and `indicatorCalculations.js` rather than duplicating indicator or observation schemas.
- `POST /api/v1/admin/economy/indicators/init` idempotently initializes canonical economic indicator definitions in `Indicator` mapped via `ECONOMY_INDICATOR_CATEGORY_MAP` (`src/services/economyIndicatorService.js`).
- Economy endpoints surface **only verified** observations (`verificationStatus: "VERIFIED"`), preserve historical reporting periods chronologically, and return `null` instead of fabricated zeros when verified values are unavailable.

### Economy Models & Categories
- **`EconomyCategory` (`src/models/EconomyCategory.js`)**: 12 seeded categories (`GDP & Economic Growth`, `Inflation & Cost of Living`, `Banking & Finance`, `Imports & Exports`, `Government Budget`, `Taxation & Revenue`, `Industry & Manufacturing`, `Employment & Labour`, `Business & Startups`, `Foreign Investment`, `Infrastructure Investment`, `International Trade`). Deletion returns `409` if referenced by economic reports.
- **`IndustrySector` (`src/models/IndustrySector.js`)**: 14 seeded structural sector profiles with descriptions, challenges, opportunities, `governmentInitiatives`, and `relatedIndicatorSlugs` (populated only with verified indicators).
- **`BusinessProfile` (`src/models/BusinessProfile.js`)**: Factual company/startup/MSME/PSU profiles (`STARTUP`, `COMPANY`, `MSME`, `PUBLIC_ENTERPRISE`, `OTHER`) with mandatory `sourceName` and `sourceUrl`, plus explicit verification (`UNVERIFIED`, `PENDING`, `VERIFIED`, `DISPUTED`). Substantive edits reset verification to `PENDING`.
- **`TradeRecord` (`src/models/TradeRecord.js`)**: Export/Import records (`EXPORT`, `IMPORT`, `MERCHANDISE`, `SERVICES`, `OTHER`) indexed uniquely by `{ tradeType, tradeCategory, partnerCountry, productCategory, reportingYear, periodType, periodLabel }` with currency, unit, reporting period, and verification fields.
- **`EconomicReport` (`src/models/EconomicReport.js`)**: Original explainers and policy/economic analyses (`EXPLAINER`, `ANALYSIS`, `ECONOMIC_OVERVIEW`, `POLICY_EXPLANATION`) with `DRAFT`/`PUBLISHED`/`ARCHIVED` workflow and source citations.

### Trade Balance Calculation Rules (`src/utils/tradeCalculations.js`)
- `calculateTradeBalance` returns `{ available: false, tradeBalance: null, reason }` whenever records mix currencies, mix units, mix `tradeCategory`, or span multiple reporting periods.
- `tradeBalance` (`totalExports - totalImports`) is calculated only when verified `EXPORT` and `IMPORT` totals exist under identical currency, unit, trade category, and reporting period.

### Public Economy Endpoints (`/api/v1/economy`)
- **Dashboard & Indicators**: `GET /overview`, `GET /highlights`, `GET /categories`, `GET /trends`, `GET /updates`, `GET /indicators`, `GET /indicators/:slug`
- **Industry Sectors**: `GET /sectors` (`page`, `limit <= 50`, `search`), `GET /sectors/:slug`
- **Businesses**: `GET /businesses` (`industry`, `businessType`, `headquarters`, `featured`, `search`, `page`, `limit <= 50`), `GET /businesses/featured`, `GET /businesses/:slug`
- **Trade**: `GET /trade`, `GET /trade/summary`, `GET /trade/partners`
- **Reports**: `GET /reports` (`category`, `reportType`, `search`, `page`, `limit <= 50`), `GET /reports/:slug`

### Admin Economy Endpoints (`Bearer <ADMIN_TOKEN>` required, `/api/v1/admin/economy`)
- `POST /indicators/init`, `DELETE /categories/:id`
- `POST /sectors`, `PATCH /sectors/:id`, `PATCH /sectors/:id/status`
- `POST /businesses`, `PATCH /businesses/:id`, `PATCH /businesses/:id/verify`, `PATCH /businesses/:id/status`
- `POST /trade`, `PATCH /trade/:id`, `PATCH /trade/:id/verify`
- `POST /reports`, `PATCH /reports/:id`, `PATCH /reports/:id/publish`, `PATCH /reports/:id/archive`

All admin endpoints validate MongoDB `ObjectId`s and HTTP(S) URLs, reject mass assignment of `createdBy`, `updatedBy`, `verifiedBy`, `verifiedAt`, `verificationStatus`, `status`, and `publishedAt`, and hide internal admin audit IDs from public responses.

## Phase 6: Science & Technology Module

### Architecture & Reuse of Phase 4 Indicators / DataSource
The Science & Technology module organizes verifiable information across Indian space research, AI, semiconductors, biotechnology, defence tech, clean technology, telecommunications, robotics, quantum technology, and digital public infrastructure.
- **No Duplicate Statistics System**: Quantitative metrics (`rd-expenditure-total`, `rd-expenditure-pct-gdp`, `patent-applications-filed`, `patent-grants-issued`, `scientific-research-publications`, `internet-penetration-pct`, `electronics-production-value`, `renewable-energy-capacity-gw`) reuse Phase 4's `Indicator`, `IndicatorObservation`, `IndicatorCategory`, `DataSource`, and `indicatorService.js`.
- `POST /api/v1/admin/technology/indicators/init` idempotently initializes those definitions with `value: null` and `verificationStatus: "UNVERIFIED"`, preserving existing verified indicators and observations.
- Referenced `DataSource` records are protected from deletion (`409`) across `IndicatorObservation`, `TradeRecord`, `TechnologyOrganization`, and `TechnologyInitiative`.

### Database Models
- **`TechnologyCategory` (`src/models/TechnologyCategory.js`)**: 12 seeded categories (`name`, `slug` unique index, `description`, `icon`, `displayOrder`, `isActive`). Referenced categories cannot be deleted (`409`).
- **`TechnologyOrganization` (`src/models/TechnologyOrganization.js`)**: Factual profiles for research institutes, space organizations, universities, startups, and companies (`GOVERNMENT`, `RESEARCH_INSTITUTE`, `SPACE_ORGANIZATION`, `UNIVERSITY`, `PRIVATE_COMPANY`, `STARTUP`, `AUTONOMOUS_INSTITUTION`, `OTHER`), unique `slug` and case-insensitive `name`, HTTP(S) source URL validation, and `VERIFIED` gating.
- **`TechnologyInitiative` (`src/models/TechnologyInitiative.js`)**: Projects, space missions, and research programmes (`ANNOUNCED`, `PLANNED`, `IN_PROGRESS`, `COMPLETED`, `ON_HOLD`, `CANCELLED`) linking category and organization, enforcing chronological `announcementDate <= launchDate <= completionDate` ordering, primary + `additionalSources`, and hiding records whose parent organization or category is inactive/unverified. (Separate `TechnologyEvent` model was omitted as `TechnologyInitiative` + `TechnologyReport` cover developments cleanly without schema duplication.)
- **`TechnologyReport` (`src/models/TechnologyReport.js`)**: Original explainers and research analyses (`EXPLAINER`, `RESEARCH_SUMMARY`, `TECHNOLOGY_OVERVIEW`, `POLICY_ANALYSIS`, `ACHIEVEMENT_REPORT`, `INDUSTRY_ANALYSIS`) with `DRAFT`/`PUBLISHED`/`ARCHIVED` workflow, non-empty HTTP(S) `sources`, validated active `relatedOrganizations`/`relatedInitiatives`/`relatedIndicators`, and verified-only public resolution.

### Verification & Source Attribution
- New `TechnologyOrganization` and `TechnologyInitiative` records start as `UNVERIFIED` and require explicit `ADMIN` verification (`PATCH .../verify`, recording `verifiedBy` and `verifiedAt`).
- Substantive edits to a `VERIFIED` or `DISPUTED` record reset `verificationStatus` to `PENDING`, clear `verifiedBy` and `verifiedAt`, and remove it from public APIs until re-verified.

### Public Technology Endpoints (`/api/v1/technology`)
- **Overview & Search**: `GET /overview`, `GET /search?q=` (returns tagged `CATEGORY`, `ORGANIZATION`, `INITIATIVE`, `REPORT` hits; excludes drafts/archived/inactive/unverified records)
- **Categories**: `GET /categories`, `GET /categories/:slug`
- **Organizations**: `GET /organizations`, `GET /organizations/:slug`
- **Initiatives**: `GET /initiatives`, `GET /initiatives/featured`, `GET /initiatives/:slug`
- **Reports**: `GET /reports`, `GET /reports/:slug`
- **Indicators**: `GET /indicators`, `GET /indicators/:slug`, `GET /indicators/:slug/history`

### Admin Technology Endpoints (`Bearer <ADMIN_TOKEN>` required, `/api/v1/admin/technology`)
- **Categories**: `GET /categories`, `POST /categories`, `PATCH /categories/:id`, `DELETE /categories/:id`
- **Organizations**: `GET /organizations`, `POST /organizations`, `PATCH /organizations/:id`, `PATCH /organizations/:id/verify`, `PATCH /organizations/:id/status`, `DELETE /organizations/:id`
- **Initiatives**: `GET /initiatives`, `POST /initiatives`, `PATCH /initiatives/:id`, `PATCH /initiatives/:id/verify`, `PATCH /initiatives/:id/status`, `DELETE /initiatives/:id`
- **Reports**: `GET /reports`, `POST /reports`, `PATCH /reports/:id`, `PATCH /reports/:id/publish`, `PATCH /reports/:id/archive`, `DELETE /reports/:id`
- **Indicators**: `POST /indicators/init`

### Seed, Testing, Limitations & Known Issues
- **Seeding**: Run `npm run seed:indicators` (if not already run) followed by `npm run seed:technology`. Zero fictional organizations, missions, or indicator observations are seeded; `/api/v1/technology/overview` reports `dataAvailable: false` until administrators add and verify primary-source data.
- **Testing**: `npm test` runs Phases 1–6 suites against isolated local MongoDB test databases (`tests/technology*.test.js` cover categories, organizations, initiatives, reports, indicators, search, overview, and RBAC/mass-assignment protections).
- **Known Limitations**: Development dependency `nodemon` carries 2 moderate transitive `minimatch` advisories (`npm audit --omit=dev` has 0 vulnerabilities). `/api/v1/technology/search` queries each of the four collections with a bounded `.limit(skip + limit)` window + `countDocuments()` before slicing results per page; this keeps memory bounded at `O(4 * (skip + limit))`, whereas high-volume multi-collection relevance ranking would require a unified database `$unionWith` aggregation or dedicated search index.

## Phase 7: Education, Healthcare & Environment Modules

### Overview & Reusable Architecture
Phase 7 covers public civic awareness across **Education** (`/api/v1/education`), **Healthcare** (`/api/v1/healthcare`), and **Environment** (`/api/v1/environment`) without patient/medical record storage or personalized medical advice.
To avoid cross-module boilerplate while preserving strict domain collection isolation, shared schema/validator/controller/route/service factories (`src/utils/domainSchemaFactory.js`, `src/validators/domainValidatorFactory.js`, `src/services/civicDomainService.js`, `src/controllers/domainControllerFactory.js`, `src/routes/domainRouteFactory.js`) back the domain collections:
- **Education**: `EducationCategory`, `EducationalInstitution`, `EducationInitiative`, `EducationReport`
- **Healthcare**: `HealthcareCategory`, `HealthcareInstitution`, `HealthcareInitiative`, `HealthcareReport`
- **Environment**: `EnvironmentCategory`, `EnvironmentInitiative`, `EnvironmentReport` *(no institutions collection or route)*

### Phase 4 Indicator & DataSource Reuse
- All measurable education, healthcare, and environment indicators reuse Phase 4's `Indicator`, `IndicatorObservation`, `IndicatorCategory`, `DataSource`, and `indicatorService.js`.
- `initializeEducationIndicators()`, `initializeHealthcareIndicators()`, and `initializeEnvironmentIndicators()` (`POST /api/v1/admin/{education|healthcare|environment}/indicators/init`) map canonical definitions to existing Phase 4 categories (`education`, `healthcare`, `environment-climate`, `energy`), initialize missing indicators at `value: null` and `verificationStatus: "UNVERIFIED"`, raise `400` if required categories are missing, and preserve verified snapshots and cross-module shared slugs (e.g. `renewable-energy-capacity-gw`).
- Deleting a `DataSource` referenced by `EducationalInstitution`, `EducationInitiative`, `HealthcareInstitution`, `HealthcareInitiative`, or `EnvironmentInitiative` returns `409 Conflict`.

### Verification, Source Attribution & Security
- Institutions and initiatives start `UNVERIFIED`, require safe HTTP(S) `sourceName`/`sourceUrl` attribution, require `ADMIN` verification (`PATCH .../verify`), and reset to `PENDING` (clearing `verifiedBy`/`verifiedAt`) on substantive edits.
- Reports enforce `DRAFT`/`PUBLISHED`/`ARCHIVED`, require active categories, non-empty valid HTTP(S) `sources`, active existing `relatedIndicators`, and verified active `relatedInstitutions`/`relatedInitiatives` on publication and `PUBLISHED` updates.
- Category deletion returns `409` if referenced by institutions, initiatives, or reports.

### Public & Admin Endpoints
- **Public**:
  - `/api/v1/education` & `/api/v1/healthcare`: `GET /overview`, `GET /search?q=`, `GET /categories`, `GET /categories/:slug`, `GET /institutions`, `GET /institutions/:slug`, `GET /initiatives`, `GET /initiatives/featured`, `GET /initiatives/:slug`, `GET /reports`, `GET /reports/:slug`, `GET /indicators`, `GET /indicators/:slug`, `GET /indicators/:slug/history`
  - `/api/v1/environment`: same endpoints excluding `/institutions` and `/institutions/:slug`
- **Admin (`Bearer <ADMIN_TOKEN>`)**: mounted at `/api/v1/admin/education`, `/api/v1/admin/healthcare`, and `/api/v1/admin/environment` (`categories` CRUD, `institutions` CRUD/verify/status for education & healthcare, `initiatives` CRUD/verify/status, `reports` CRUD/publish/archive, `POST /indicators/init`).

### Seeding, Testing & Known Limitations
- **Seeding**: Run `npm run seed:education`, `npm run seed:healthcare`, and `npm run seed:environment` (10 categories each, zero fictional institutions, schemes, or metrics).
- **Testing**: `npm test` runs `tests/education.test.js`, `tests/healthcare.test.js`, and `tests/environment.test.js` alongside all Phase 1–6 suites against isolated local MongoDB databases.
- **Known Limitations**: Domain `/search?q=` uses bounded per-collection `.limit(skip + limit)` regex queries; public `/overview` returns `dataAvailable: false` until primary-source observations, entities, or reports are verified/published by an `ADMIN`.

## Politics & Governance Module (Phase 8)

- **Scope**: Strict political neutrality and source-attributed coverage across 7 MongoDB models (`PoliticalParty`, `PoliticianProfile`, `Constituency`, `Election`, `ElectionResult`, `ParliamentaryRecord`, `GovernmentPolicy`), keeping `verificationStatus` non-verified until reviewed by an `ADMIN` with primary sources (ECI, Parliament / Digital Sansad, PIB, India Code, or official legislative sources).
- **Historical & Integrity Safeguards**:
  - `PoliticalParty`: Case-insensitive unique `name` index (`unique_political_party_name`), unique `slug`, and distinct `registrationStatus` vs `recognitionStatus`.
  - `Constituency`: Unique `(constituencyType, state, constituencyCode)` (`unique_constituency_type_state_code`), `LOK_SABHA` / `VIDHAN_SABHA` parent-child validation, and `boundaryHistory`.
  - `PoliticianProfile`: Preserves historical party affiliations in `partyHistory` when `politicalParty` changes and rejects overlapping exclusive terms in `previousPositions`.
  - `Election` & `ElectionResult`: Validates chronological dates (`announcementDate <= pollingStartDate <= pollingEndDate <= countingDate <= resultPublicationDate`), single `position: 1` (`WON`/`UNCONTESTED`) per `(election, constituency)` for `LOK_SABHA` (matching `LOK_SABHA` constituency) and `STATE_ASSEMBLY` (`VIDHAN_SABHA` constituency), explicit per-seat `seatNumber >= 1` bounded by `Election.totalSeats` when configured (separate from `totalConstituencies`) plus `electoralUnit`, competing candidates on the same seat, `position: 1` per seat winner, and DB partial unique winner index `unique_seat_winner_per_election_constituency` for `RAJYA_SABHA` (`RAJYA_SABHA_REPRESENTATION` unit), explicit rejection (`400`) of unsupported STV round/transfer/quota/elimination submissions, `winningStatus: "UNKNOWN"` exclusion from public endpoints, explicit rejection (`400`) of unsupported `PRESIDENTIAL` (weighted electoral college) and `LOCAL_BODY` (ward/panchayat) result entries, `totalVotes <= totalValidVotes`, unique `(election, constituency, candidateName)`, and immutable historical `partyNameSnapshot`.
  - `ParliamentaryRecord`: Descriptive and structured attendance/question/bill counts default to `null` when unavailable (never coerced to `0`), hidden publicly if the parent politician is inactive or unverified.
  - `GovernmentPolicy`: Maintains `versionNumber` and `versionHistory` snapshots on substantive edits, resets verification to `PENDING`, and returns `linkedIndicators` filtered to active `VERIFIED` Phase 4 `Indicator` snapshot summaries whose `IndicatorCategory` is active (without duplicating full `IndicatorObservation` histories, which remain on `GET /api/v1/indicators/:slug/history`).
- **Public Routes** (`/api/v1/politics`): `GET /overview`, `/parties`, `/parties/:slug`, `/politicians`, `/politicians/:slug`, `/politicians/:slug/parliamentary-records`, `/constituencies`, `/constituencies/:slug`, `/constituencies/:slug/results`, `/elections`, `/elections/:slug`, `/elections/:slug/results`, `/results`, `/results/:id`, `/parliament`, `/parliament/:id`, `/policies`, `/policies/:slug`.
- **Admin Routes** (`/api/v1/admin/politics`, requires `ADMIN` JWT): Full CRUD, `/verify`, `/status` (where applicable), and deletion protections (`409` on referenced parties, constituencies, politicians, elections, and `DataSource` records).
- **External Integrations & Known Limitations**: Live automated scraping from ECI, MyNeta, ADR, or PRS is intentionally omitted where no authorized open API exists; all records require authenticated admin curation or verified primary-source import.

## Manifesto Management & Fact-Checking Module (Phase 9)

- **Database Models**:
  - `PartyManifesto`: Political party manifestos tied to `PoliticalParty` + `Election`, enforcing unique `(politicalParty, election, manifestoVersion)`, preserving `versionHistory`, and requiring `VERIFIED` status before `PUBLISHED`.
  - `ManifestoPromise`: Normalized election promises retaining `sourceQuote` and `sourceUrl`, nullable `progressPercentage` (requires `progressMethodology`, never coerced to `0`), traceable `statusHistory`, retry-safe idempotent `reconcilePromiseEvidenceStatus` (`evidenceSyncStatus`: `SYNCED` | `PENDING_SYNC` | `SYNC_FAILED` + recoverable reconciliation via `POST /api/v1/admin/promises/:id/reconcile-evidence`), automatic `COMPLETED -> UNDER_REVIEW` demotion if primary verified supporting evidence is edited/disputed, and blocking `COMPLETED` unless verified non-`NEWS_REPORT` supporting evidence exists.
  - `PromiseEvidence`: Source-attributed evidence (`GOVERNMENT_REPORT`, `OFFICIAL_STATISTICS`, `PARLIAMENTARY_RECORD`, `AUDIT_REPORT`, `COURT_DOCUMENT`, `RESEARCH_PAPER`, `NEWS_REPORT`, `OTHER`) linked to promises and reusable by fact-checks; guards `DataSource` deletions (`409`) and resets verification on substantive edits.
  - `PromiseComparison`: Admin-verified promise equivalence mappings (`methodology`, `sourceName`, `sourceUrl`) ensuring comparable promises are never assumed equivalent by title similarity alone.
  - `FactCheck`: Claim investigations supporting `DRAFT -> UNDER_REVIEW -> VERIFIED -> PUBLISHED` plus `NEEDS_REVISION`, `REJECTED`, and `ARCHIVED`, recording immutable `reviewHistory` and full `publishedVersions` snapshots whenever a published fact-check is substantively edited, and preventing creator self-verification (`403`).
- **Verdict Definitions**: `TRUE`, `MOSTLY_TRUE`, `PARTLY_TRUE`, `MISLEADING`, `MOSTLY_FALSE`, `FALSE`, `UNVERIFIABLE` (explicitly kept distinct from `FALSE` when public data is unavailable), and `OUT_OF_CONTEXT`. All factual verdicts (`!= UNVERIFIABLE`) require source references or verified evidence before verification.
- **Public APIs** (verified & published/active only, omitting internal audit fields):
  - `GET /api/v1/manifestos`, `/manifestos/compare?partyIds=...&category=...`, `/manifestos/:slug`, `/manifestos/:slug/promises`, `/manifestos/:slug/categories`, `/manifestos/:slug/summary`
  - `GET /api/v1/promises`, `/promises/:id`, `/promises/:id/evidence`, `/promises/:id/history`
  - `GET /api/v1/fact-checks`, `/fact-checks/:slug`
- **Admin APIs** (`ADMIN` JWT required):
  - `/api/v1/admin/manifestos` (`GET`, `POST`, `POST /comparisons`, `PATCH /comparisons/:id/verify`, `PATCH /:id`, `POST /:id/verify`, `POST /:id/publish`, `POST /:id/archive`, `DELETE /:id` for unreferenced non-published drafts)
  - `/api/v1/admin/promises` (`GET`, `POST`, `PATCH /:id`, `POST /:id/status`, `POST /:id/verify`, `POST /:id/archive`, `POST /:id/evidence`, `POST /:id/reconcile-evidence`)
  - `/api/v1/admin/evidence` (`PATCH /:evidenceId`, `POST /:evidenceId/verify`, `DELETE /:evidenceId`)
  - `/api/v1/admin/fact-checks` (`GET`, `GET /:id`, `POST`, `PATCH /:id`, `POST /:id/submit-review`, `POST /:id/verify`, `POST /:id/publish`, `POST /:id/reject`, `POST /:id/archive`)
- **Political Neutrality & Limitations**: CIVIQ never assigns party scores, rankings, or automated AI verdicts. Automated scraping of political party sites is not implemented; all entries require verified admin curation with primary sources. Missing data is explicitly represented as unavailable rather than failure.
- **Testing & Seeding**: Run `npm run seed:manifestos` for a non-destructive reference check and `npm test` (including `tests/manifesto.test.js`, `tests/promise.test.js`, `tests/factCheck.test.js`, `tests/manifestoCompare.test.js`).

### Phase 10 — Rankings & Comparisons Module

The Rankings & Comparisons module helps citizens explore India's global positions, state-wise rankings, historical ranking trends, country-to-country & state-to-state indicator comparisons, and transparent ranking methodologies without inventing ranks or scores.

- **Data Integrity & Transparency Rules**:
  - **Official vs Derived Distinction**: `RankingIndex` separates `OFFICIAL_PUBLISHED` external rankings (e.g. UNDP, WIPO) from `INDICATOR_DERIVED` rankings computed transparently via an `APPROVED` `RankingMethodology` over verified Phase 4 `IndicatorObservation` records.
  - **Immutable Editions**: Historical ranking editions (`seriesKey` + `edition` + `reportingYear`) coexist without overwriting prior years; `/calculate` returns HTTP `409` if an edition already has entries/provenance.
  - **Honest Missing Data & Basis Safety**: Missing `rank` defaults to `null` (never `0` or `"N/A"`). Country comparisons enforce matching `unit`, `valuationBasis` (`NOMINAL`, `PPP`, `CONSTANT_USD`, `LOCAL_CURRENCY`, `NONE`), and `scaleBasis` (`TOTAL`, `PER_CAPITA`, `PERCENTAGE_GDP`, `INDEX`, `NONE`) and return HTTP `409` on incompatible basis mixing. Entities missing verified observations return `available: false` and `value: null`.
  - **DataSource Protection**: Deleting a `DataSource` referenced by `RankingIndex` or `RankingEntry` returns HTTP `409`.
- **Public Ranking Endpoints (`/api/v1/rankings`)**:
  - `GET /api/v1/rankings` — Paginated published & verified rankings (filterable by `category`, `geographicScope`, `rankingType`, `edition`, `year`, `country`, `state`, `search`)
  - `GET /api/v1/rankings/categories` — Active ranking categories
  - `GET /api/v1/rankings/india` & `GET /api/v1/rankings/india/global-position` — India's verified global positions and state index summary with comparable edition movement
  - `GET /api/v1/rankings/countries/:countryCode` & `GET /api/v1/rankings/countries/:countryCode/compare` — Verified country entries and peer comparisons (ISO 3166-1 alpha-3)
  - `GET /api/v1/rankings/states`, `GET /api/v1/rankings/states/:stateCode`, `GET /api/v1/rankings/states/:stateCode/history` — Verified Indian state/UT rankings and edition history
  - `GET /api/v1/rankings/:slug`, `/:slug/entries`, `/:slug/history`, `/:slug/methodology` — Index details, verified entries, chronological edition timeline, and linked methodology
- **Public Comparison Endpoints (`/api/v1/comparisons`)**:
  - `GET /api/v1/comparisons/countries` — Side-by-side verified country comparison on matching indicator & basis
  - `GET /api/v1/comparisons/states` — Multi-state comparison delegated to Phase 4 `compareStates` engine
  - `GET /api/v1/comparisons/rankings` — Compare 2–6 verified ranking indices and optional country/state positions
  - `GET /api/v1/comparisons/indicators` — Unified country or state indicator comparison
- **Admin Endpoints (`/api/v1/admin/...`, ADMIN JWT required)**:
  - `/api/v1/admin/ranking-categories` — CRUD & reference-protected delete (`409`)
  - `/api/v1/admin/ranking-methodologies` — Create, edit (resets `APPROVED` -> `DRAFT`), approve, archive
  - `/api/v1/admin/rankings` — Create, edit, verify, publish, archive, `POST /:id/calculate`, and `POST /:id/entries`
  - `/api/v1/admin/ranking-entries` — List, update (resets `verificationStatus` -> `PENDING`), verify, and delete entries
- **Testing & Seeding**: Run `npm run seed:rankings` to idempotently seed the 10 default `RankingCategory` records (zero synthetic rankings or scores are seeded) and `npm test` (including `tests/rankingCategory.test.js`, `tests/ranking.test.js`, `tests/rankingComparison.test.js`, `tests/rankingMethodology.test.js`).

### Phase 11 — Knowledge Hub & India Map Modules

Phase 11 introduces two interconnected public-information modules reusing Phase 3–10 infrastructure:

#### Module A — Knowledge Hub, Constitution, History & Institutions
- **Models**: [`KnowledgeCategory.js`](src/models/KnowledgeCategory.js) (15 seeded categories with parent-child cycle protection), [`KnowledgeArticle.js`](src/models/KnowledgeArticle.js) (versioned educational explainers/glossary/guides linked to Indicators, Rankings, News, Policies, Promises, and Indian states), [`ConstitutionProvision.js`](src/models/ConstitutionProvision.js) (string identifiers like `"21A"` / `"239AA"`, verbatim `originalText` separate from `simplifiedExplanation`, `amendmentHistory`, and `versionHistory`), [`HistoricalEvent.js`](src/models/HistoricalEvent.js) (explicit `datePrecision` / `isDateUncertain`, scholarly interpretations distinct from source evidence, cycle-safe links), and [`Institution.js`](src/models/Institution.js).
- **Public APIs**:
  - `/api/v1/knowledge` (`/categories`, `/categories/:slug`, `/articles`, `/articles/:slug`, `/articles/:slug/related`, `/search`, `/featured`, `/glossary`, `/institutions`)
  - `/api/v1/constitution` (`/parts`, `/parts/:partNumber`, `/articles`, `/articles/:articleNumber`, `/articles/:articleNumber/history`, `/schedules`, `/schedules/:scheduleNumber`, `/amendments`, `/search`)
  - `/api/v1/history` (`/timeline` separating dated chronology from uncertain-date events, `/events`, `/events/:slug`, `/periods`, `/search`)
  - `/api/v1/institutions` (`/`, `/categories`, `/:slug`, `/:slug/related`)

#### Module B — India Map & Geographic Hierarchy
- **Models**: [`GeographicRegion.js`](src/models/GeographicRegion.js) (`COUNTRY`, `STATE`, `UNION_TERRITORY`, `DISTRICT`, reusing Phase 4 `INDIAN_STATE_CODES`, GeoJSON coordinate & ring validation capped at 512 KB, archival lineage) and [`MapLayer.js`](src/models/MapLayer.js) (reusing Phase 4 `Indicator`, Phase 10 `RankingIndex`, and `DataSource`, degrading cleanly to `UNAVAILABLE` if linked records become inactive/unverified).
- **Public APIs**: `/api/v1/map` (`/overview`, `/layers`, `/layers/:slug`, `/regions`, `/regions/:code`, `/states`, `/states/:stateCode`, `/states/:stateCode/districts`, `/districts/:districtCode`, `/regions/:code/indicators`, `/regions/:code/rankings`, `/regions/:code/news`, `/regions/:code/knowledge`, `/compare`).
- **Admin APIs & Security**: `/api/v1/admin/knowledge/*`, `/api/v1/admin/constitution/*`, `/api/v1/admin/history/*`, `/api/v1/admin/institutions/*`, and `/api/v1/admin/map/*` enforce `authMiddleware` + `roleMiddleware("ADMIN")`, mass-assignment guards, verification-before-publish, substantive edit resets (`PENDING` + version history), and `DataSource` `409` delete protection.
- **Limitations**: Verified district boundary GeoJSON polygons are not fabricated; district exploration omits boundaries (`geometryStatus: "UNAVAILABLE"`) unless source-verified GeoJSON is explicitly curated, and district-level Phase 4 indicators report `dataAvailable: false`.
- **Testing & Seeding**: Run `npm run seed:knowledge` to idempotently seed the 15 default `KnowledgeCategory` records (zero synthetic articles, constitutional provisions, historical events, or geometries seeded) and `npm test` (including `tests/knowledge.test.js`, `tests/constitution.test.js`, `tests/historyInstitution.test.js`, `tests/map.test.js`).

### Phase 12 — Final Integration, Security & Production Deployment

#### Security, Rate Limiting & Hardening
- **Request Correlation & NoSQL Guards**: Every response includes `X-Request-Id` (`req.id`) echoed from validated caller headers or generated via `crypto.randomUUID()`, logged alongside centralized errors. Requests containing `$`-prefixed keys or prototype-pollution keys (`__proto__`, `constructor`, `prototype`) in query, params, or JSON body are rejected with HTTP `400`.
- **Structured Logging Redaction**: [`src/utils/logger.js`](src/utils/logger.js) redacts `password`, `currentPassword`, `newPassword`, `token`, `authorization`, `secret`, `jwtAccessSecret`, `mongodbUri`, and embedded `mongodb://` / `mongodb+srv://` credentials from log metadata.
- **Rate Limits**:
  - General API (`/api/v1/*`, excluding health probes and auth endpoints): `300` requests / 15 min per IP in production (`trust proxy: 1`).
  - Search & comparison endpoints (`/comparisons`, `/map/compare`, `/knowledge/search`, `/constitution/search`, `/history/search`): `90` requests / 15 min per IP in production.
  - Auth endpoints (`/auth/register`, `/auth/login`, `/users/me/password`): `10` requests / 15 min per IP in production.
  - *Scaling Limitation*: Default `express-rate-limit` uses in-memory stores per instance; multi-instance horizontal deployments require a shared external store (e.g., Redis) for synchronized rate limits.

#### Database Reliability & Concurrency Considerations
- **Connection Pooling**: [`src/config/db.js`](src/config/db.js) configures `maxPoolSize` (`MONGODB_MAX_POOL_SIZE`, default `10`), `minPoolSize` (`2` in production), `serverSelectionTimeoutMS: 5000`, and `socketTimeoutMS` (`MONGODB_SOCKET_TIMEOUT_MS`, default `45000`).
- **Single-Instance vs Multi-Instance Scaling**: Phase 9's `withPromiseSyncLock` serializes `reconcilePromiseEvidenceStatus` safely within a **single Node.js process**, and standalone MongoDB cannot execute multi-document ACID transactions across `DataSource` delete `exists()` checks or cross-collection writes. For multi-instance horizontal scaling, run MongoDB Atlas (replica set) with distributed locks or multi-document transactions.

#### External Integrations & Scheduled Jobs Status
- **External Integrations**: No unconfigured external scraper or third-party provider API (ECI, ADR, PRS, MoSPI, RBI, data.gov.in, Survey of India, Census, News APIs) is active. All modules operate safely on admin-verified MongoDB records with mandatory source attribution (`sourceName`, `sourceUrl`) until authorized external API credentials and licensing are explicitly configured.
- **Scheduled Jobs**: No background cron workers are active (`src/jobs/` is intentionally absent); all seeding scripts (`npm run seed:*`) run explicitly on demand.

#### Health Checks & Production Deployment Guide (Render + MongoDB Atlas)
1. **Health Endpoints**:
   - `GET /api/v1/health` — Overall API + database status (`200` connected, `503` degraded).
   - `GET /api/v1/health/live` — Liveness probe (`200` when Express process is running).
   - `GET /api/v1/health/ready` — Readiness probe (`200` only when MongoDB `readyState === 1`, else `503`).
2. **MongoDB Atlas Setup**: Provision an Atlas cluster (M0/M10+ replica set), create a least-privilege database user (`readWrite` on the `civiq` database), configure IP/VPC network access, and keep automatic backups / continuous point-in-time snapshots enabled. Never embed real credentials in Git or docs.
3. **Environment Variables**: Configure `NODE_ENV=production`, `PORT` (assigned by host, e.g. `10000`), `API_PREFIX=/api/v1`, `MONGODB_URI`, `CLIENT_URL` (exact frontend `https://...` origins, comma-separated, never `*`), `JWT_ACCESS_SECRET` (64+ hex chars from `crypto.randomBytes(32).toString('hex')`), `JWT_ACCESS_EXPIRES_IN=15m`, `BCRYPT_SALT_ROUNDS=12`, optional `MONGODB_MAX_POOL_SIZE=10`, `MONGODB_SOCKET_TIMEOUT_MS=45000`.
4. **Render Hosting**: Deploy via [`render.yaml`](render.yaml) (`rootDir: backend`, build: `npm ci --omit=dev`, start: `npm start`, health check: `/api/v1/health/ready`, Node `>=20.0.0`).
5. **Post-Deploy Verification, Monitoring & Rollback**: Run reference seed scripts (`npm run seed:categories`, `seed:indicators`, `seed:economy`, `seed:technology`, `seed:education`, `seed:healthcare`, `seed:environment`, `seed:politics`, `seed:manifestos`, `seed:rankings`, `seed:knowledge`), smoke-test `/api/v1/health/ready` and `/api/v1/auth/login`, monitor structured JSON error logs & HTTP `5xx`/`429` rates, and roll back via Render's previous deployment snapshot + MongoDB Atlas backup restore if needed.
- **Phase 12 Tests**: `tests/deploymentIntegration.test.js` covers liveness/readiness probes, NoSQL operator guards, secret log redaction, CORS allowlist, production env validation, request correlation IDs, and full module route mounting.




