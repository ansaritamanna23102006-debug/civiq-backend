import {
  getDashboardCategories,
  getDashboardHighlights,
} from "../../services/dashboardService.js";
import { getEconomyOverview } from "../../services/economyService.js";
import educationDomainService from "../../services/educationService.js";
import environmentDomainService from "../../services/environmentService.js";
import { listPublicFactChecks } from "../../services/factCheckService.js";
import healthcareDomainService from "../../services/healthcareService.js";
import { listPublicIndicators } from "../../services/indicatorService.js";
import {
  getConstitutionArticle,
  getConstitutionOverview,
  listHistoricalEvents,
  listPublicArticles,
  listPublicInstitutions,
  searchConstitution,
} from "../../services/knowledgeService.js";
import {
  compareManifestos,
  listPublicManifestos,
  listPublicPromises,
} from "../../services/manifestoService.js";
import { getMapOverview, getPublicRegionByCode } from "../../services/mapService.js";
import { listPublishedNews } from "../../services/newsService.js";
import { getPoliticsOverview } from "../../services/politicsService.js";
import {
  getIndiaGlobalPosition,
  listPublicRankings,
} from "../../services/rankingService.js";
import { getTechnologyOverview } from "../../services/technologyService.js";
import { listMpladsWorks } from "../../integrations/indiaElections/indiaElections.service.js";
import { listLokSabhaMps, listMlas } from "../../integrations/myneta/myneta.service.js";

const CIVIQ_DIRECTORY = [
  {
    route: "/constitution-book",
    title: "Interactive Constitution Book",
    module: "constitution",
    keywords: ["constitution book", "interactive book", "preamble book", "read constitution"],
    description: "Read the Constitution of India page-by-page with Parts, Articles, Schedules, and amendments.",
  },
  {
    route: "/constitution",
    title: "Constitution & Rights Explorer",
    module: "constitution",
    keywords: ["constitution", "fundamental rights", "directive principles", "article", "amendment"],
    description: "Browse constitutional provisions, Fundamental Rights, Fundamental Duties, and amendment history.",
  },
  {
    route: "/dashboard",
    title: "India National Dashboard",
    module: "dashboard",
    keywords: ["dashboard", "overview", "national indicators", "gdp", "population", "macro"],
    description: "Explore verified national indicators across economy, population, health, education, and environment.",
  },
  {
    route: "/explore",
    title: "Explore Indicators & Sectors",
    module: "dashboard",
    keywords: ["explore", "indicators", "economy", "education", "healthcare", "environment", "sector"],
    description: "Filter and compare official verified development indicators across sectors and states.",
  },
  {
    route: "/politics",
    title: "Politics, 2024 Lok Sabha MPs, MLAs & MPLADS",
    module: "politics",
    keywords: ["politics", "mp", "mps", "mla", "mlas", "mplads", "myneta", "parliament", "election", "lok sabha", "rajya sabha"],
    description: "View parliamentary records, political parties, 2024 Lok Sabha MPs, state MLAs, and MPLADS works.",
  },
  {
    route: "/ruling-pm",
    title: "Current Government & Prime Minister",
    module: "politics",
    keywords: ["prime minister", "ruling", "cabinet", "union government", "pm"],
    description: "Learn about the current Union Government structure, constitutional offices, and governance overview.",
  },
  {
    route: "/manifesto",
    title: "Party Manifestos Explorer",
    module: "manifesto",
    keywords: ["manifesto", "manifestos", "election promises", "party platform"],
    description: "Examine published party manifestos and source-attributed policy commitments.",
  },
  {
    route: "/promises",
    title: "Manifesto Promises Tracker",
    module: "manifesto",
    keywords: ["promise tracker", "promises", "implementation status", "evidence"],
    description: "Track implementation status and verified supporting/contradicting evidence for manifesto promises.",
  },
  {
    route: "/fact-check",
    title: "Fact-Check Explorer",
    module: "fact-check",
    keywords: ["fact check", "fact-check", "claim", "verdict", "verify claim"],
    description: "Read neutral, source-verified investigations evaluating public and political claims.",
  },
  {
    route: "/comparison",
    title: "Compare Parties & States",
    module: "rankings",
    keywords: ["compare", "comparison", "compare parties", "compare states"],
    description: "Compare political manifestos or state development indicators side by side.",
  },
  {
    route: "/rankings",
    title: "India State & Global Rankings",
    module: "rankings",
    keywords: ["ranking", "rankings", "global rank", "state rank", "index", "hdi", "competitiveness"],
    description: "Explore India's global positions and state/UT rankings with full methodology transparency.",
  },
  {
    route: "/india-map",
    title: "Interactive Map of India",
    module: "map",
    keywords: ["india map", "map", "state map", "union territory", "district"],
    description: "Explore Indian states and Union Territories interactively with verified regional indicators.",
  },
  {
    route: "/aqi",
    title: "National Air Quality Monitor",
    module: "environment",
    keywords: ["aqi", "air quality", "pollution", "pm2.5", "environment monitor"],
    description: "Inspect state-wise air quality and environmental monitoring data across India.",
  },
  {
    route: "/history",
    title: "History of India (1947-2026)",
    module: "history",
    keywords: ["history", "1947", "independence", "timeline", "post-independence"],
    description: "Walk through verified historical milestones, policies, and events from 1947 to 2026.",
  },
  {
    route: "/technology",
    title: "Science & Technology in India",
    module: "technology",
    keywords: ["technology", "isro", "science", "digital public infrastructure", "upi", "innovation"],
    description: "Discover Indian scientific institutions, space milestones, and national technology initiatives.",
  },
  {
    route: "/news",
    title: "Verified News & Briefings",
    module: "news",
    keywords: ["news", "current affairs", "briefings", "updates"],
    description: "Read source-verified civic news briefings tagged by category and state.",
  },
  {
    route: "/knowledge",
    title: "CIVIQ Knowledge Hub",
    module: "knowledge",
    keywords: ["knowledge", "glossary", "explainer", "institutions", "civics guide"],
    description: "Study structured civic explainers, government institutions, and terminology.",
  },
  {
    route: "/sources",
    title: "Verified Data Sources",
    module: "general",
    keywords: ["sources", "data sources", "methodology", "attribution"],
    description: "Inspect the primary official and institutional sources powering CIVIQ datasets.",
  },
  {
    route: "/faq",
    title: "Frequently Asked Questions",
    module: "faq",
    keywords: ["faq", "help", "how civiq works", "neutrality"],
    description: "Read answers on CIVIQ's neutrality policy, verification standards, and data limitations.",
  },
];

const CONTEXT_SUGGESTIONS = {
  constitution: [
    "Explain Fundamental Rights vs Directive Principles in simple terms.",
    "What does Article 21 protect according to India's Constitution?",
    "How is the Constitution of India amended under Article 368?",
  ],
  politics: [
    "What is the difference between Lok Sabha and Rajya Sabha?",
    "How can citizens inspect 2024 MP affidavits and MPLADS works on CIVIQ?",
    "What do declared criminal cases in MyNeta affidavits mean legally?",
  ],
  manifesto: [
    "How does CIVIQ track and verify manifesto promises objectively?",
    "What evidence statuses are used when auditing a promise?",
    "Compare public manifesto tracking without political bias.",
  ],
  "fact-check": [
    "How does CIVIQ evaluate whether a civic claim is verified or misleading?",
    "Show the latest verified fact-checks on CIVIQ.",
    "Why is primary source attribution required in fact-checks?",
  ],
  rankings: [
    "Where does India stand in global rankings currently verified on CIVIQ?",
    "How should state-to-state rankings be interpreted with methodology notes?",
    "Compare ranking data limitations vs raw economic indicators.",
  ],
  dashboard: [
    "Summarize the latest verified national indicators on CIVIQ's dashboard.",
    "What is the difference between nominal GDP and PPP GDP?",
    "Which CIVIQ sectors currently have live vs archived indicator data?",
  ],
  history: [
    "Summarize key constitutional milestones between 1947 and 1950.",
    "How did the 1991 economic reforms reshape India's economy?",
    "Highlight major post-independence scientific milestones.",
  ],
  map: [
    "Which states and Union Territories are covered in CIVIQ's India Map?",
    "How can I compare regional indicators across Indian states?",
    "What does CIVIQ's Air Quality Monitor track across states?",
  ],
  environment: [
    "Explain what AQI categories measure and health impacts in India.",
    "Which environmental indicators are tracked in CIVIQ?",
    "How do state air quality observations differ across seasons?",
  ],
  technology: [
    "What major science and technology initiatives are documented on CIVIQ?",
    "How does India's Digital Public Infrastructure work (UPI, Aadhaar, ONDC)?",
    "Which Indian space and research institutions appear in CIVIQ?",
  ],
  news: [
    "Summarize recent verified civic briefings published on CIVIQ.",
    "How does CIVIQ verify news sources before publishing?",
    "Where can I filter briefings by state or civic category?",
  ],
  general: [
    "Give me a quick guided tour of what I can explore on CIVIQ.",
    "Explain Fundamental Rights in the Indian Constitution clearly.",
    "What verified indicators and rankings does CIVIQ currently track?",
  ],
};

const INDIAN_STATES_MAP = {
  "andhra pradesh": "AP",
  "arunachal pradesh": "AR",
  assam: "AS",
  bihar: "BR",
  chhattisgarh: "CG",
  goa: "GA",
  gujarat: "GJ",
  haryana: "HR",
  "himachal pradesh": "HP",
  jharkhand: "JH",
  karnataka: "KA",
  kerala: "KL",
  "madhya pradesh": "MP",
  maharashtra: "MH",
  manipur: "MN",
  meghalaya: "ML",
  mizoram: "MZ",
  nagaland: "NL",
  odisha: "OD",
  punjab: "PB",
  rajasthan: "RJ",
  sikkim: "SK",
  "tamil nadu": "TN",
  telangana: "TS",
  tripura: "TR",
  "uttar pradesh": "UP",
  uttarakhand: "UK",
  "west bengal": "WB",
  delhi: "DL",
  "jammu and kashmir": "JK",
  ladakh: "LA",
  puducherry: "PY",
  chandigarh: "CH",
};

export function getContextualSuggestions(currentPage = "/", selectedModule = "general") {
  const mod =
    selectedModule && CONTEXT_SUGGESTIONS[selectedModule]
      ? selectedModule
      : CIVIQ_DIRECTORY.find((d) => d.route === currentPage)?.module || "general";
  return CONTEXT_SUGGESTIONS[mod] || CONTEXT_SUGGESTIONS.general;
}

export function matchNavigationQuery(message = "") {
  const lower = String(message).toLowerCase().trim();
  const isPureNavigation =
    /^(?:where\s+(?:is|can\s+i\s+(?:find|open|see|view))|how\s+(?:do\s+i\s+(?:go|get|open|navigate)|to\s+open)|take\s+me\s+to|open\s+(?:the\s+)?|go\s+to\s+(?:the\s+)?|show\s+me\s+the\s+link\s+to)\b/i.test(
      lower
    ) && lower.length <= 100;

  if (!isPureNavigation) return null;

  const matched = [];
  for (const item of CIVIQ_DIRECTORY) {
    if (item.keywords.some((kw) => lower.includes(kw))) {
      matched.push(item);
    }
  }

  if (matched.length === 0) return null;

  const primary = matched[0];
  const extra = matched.slice(1, 3);
  const lines = [
    `You can open **${primary.title}** directly on CIVIQ at \`${primary.route}\`.`,
    primary.description,
  ];
  if (extra.length > 0) {
    lines.push("", "Related CIVIQ sections:", ...extra.map((e) => `- **${e.title}** (\`${e.route}\`): ${e.description}`));
  }

  return {
    reply: lines.join("\n"),
    relatedPages: matched.slice(0, 4).map((m) => ({
      title: m.title,
      route: m.route,
      module: m.module,
    })),
    sources: [{ name: "CIVIQ Platform Navigation Directory", type: "PLATFORM_ROUTE" }],
  };
}

function detectTopics(message, context) {
  const lower = String(message || "").toLowerCase();
  const mod = context?.selectedModule || "general";
  const page = context?.currentPage || "/";

  const topics = new Set();
  if (mod !== "general") topics.add(mod);
  if (page === "/constitution" || page === "/constitution-book") topics.add("constitution");
  if (page === "/history") topics.add("history");
  if (page === "/politics" || page === "/ruling-pm") topics.add("politics");
  if (page === "/manifesto" || page === "/promises") topics.add("manifesto");
  if (page === "/fact-check" || page === "/investigations") topics.add("fact-check");
  if (page === "/rankings" || page === "/ranking" || page === "/comparison") topics.add("rankings");
  if (page === "/india-map" || page === "/map") topics.add("map");
  if (page === "/aqi") topics.add("environment");
  if (page === "/dashboard" || page === "/explore") topics.add("dashboard");
  if (page === "/news") topics.add("news");
  if (page === "/technology") topics.add("technology");

  if (/\b(constitution|article\s*\d+|preamble|fundamental rights|dpsp|schedule|amendment|basic structure|parliament)\b/i.test(lower)) {
    topics.add("constitution");
  }
  if (/\b(history|1947|independence|emergency|reforms|1991|timeline|kargil|partition|milestone)\b/i.test(lower)) {
    topics.add("history");
  }
  if (/\b(mp|mps|mla|mlas|mplads|myneta|election|lok sabha|rajya sabha|party|parties|politician|minister|constituency)\b/i.test(lower)) {
    topics.add("politics");
  }
  if (/\b(manifesto|promise|promises|fulfilled|stalled)\b/i.test(lower)) {
    topics.add("manifesto");
  }
  if (/\b(fact[- ]?check|claim|verdict|misleading|verified claim)\b/i.test(lower)) {
    topics.add("fact-check");
  }
  if (/\b(rank|ranking|rankings|index|hdi|global position|competitiveness|score)\b/i.test(lower)) {
    topics.add("rankings");
  }
  if (/\b(gdp|economy|inflation|cpi|repo|currency|rbi|trade|population|literacy|indicator|growth|budget|fiscal)\b/i.test(lower)) {
    topics.add("dashboard");
    topics.add("economy");
  }
  if (/\b(aqi|air quality|pollution|environment|climate|forest|renewable)\b/i.test(lower)) {
    topics.add("environment");
  }
  if (/\b(education|school|university|healthcare|hospital|mortality|life expectancy)\b/i.test(lower)) {
    topics.add("social");
  }
  if (/\b(tech|technology|isro|space|upi|digital|ai|semiconductor|science)\b/i.test(lower)) {
    topics.add("technology");
  }
  if (/\b(map|state|union territory|district)\b/i.test(lower)) {
    topics.add("map");
  }
  if (/\b(news|latest|headline|briefing|current affairs)\b/i.test(lower)) {
    topics.add("news");
  }
  if (/\b(institution|supreme court|election commission|cag|upsc|niti aayog|judiciary)\b/i.test(lower)) {
    topics.add("institutions");
  }

  if (topics.size === 0) {
    topics.add("dashboard");
  }
  return topics;
}

function extractArticleNumber(message) {
  const match = String(message || "").match(/\barticle\s+(\d+[a-zA-Z]*)\b/i);
  return match ? match[1].toUpperCase() : null;
}

function extractMatchedState(message) {
  const lower = String(message || "").toLowerCase();
  for (const [name, code] of Object.entries(INDIAN_STATES_MAP)) {
    if (lower.includes(name)) {
      return {
        name: name.replace(/\b\w/g, (c) => c.toUpperCase()),
        code,
      };
    }
  }
  return null;
}

async function withSoftTimeout(promise, ms = 2500) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("Retrieval timeout")), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function retrieveCiviqContext(message, context) {
  const topics = detectTopics(message, context);
  const articleNum = extractArticleNumber(message);
  const matchedState = extractMatchedState(message);
  const searchSnippet = String(message || "")
    .replace(/[^\w\s-]/g, " ")
    .trim()
    .slice(0, 60);

  const lines = [];
  const sourcesMap = new Map();
  const relatedPagesMap = new Map();
  const unavailableNotes = [];

  const addSource = (name, url, detail) => {
    if (!name) return;
    const key = `${name}|${url || ""}`;
    if (!sourcesMap.has(key)) {
      sourcesMap.set(key, {
        name: String(name),
        url: url || null,
        detail: detail || null,
      });
    }
  };

  const addPage = (route) => {
    const match = CIVIQ_DIRECTORY.find((d) => d.route === route);
    if (match && !relatedPagesMap.has(match.route)) {
      relatedPagesMap.set(match.route, {
        title: match.title,
        route: match.route,
        module: match.module,
      });
    }
  };

  const tasks = [];

  if (topics.has("constitution") || articleNum) {
    addPage("/constitution");
    addPage("/constitution-book");
    tasks.push(
      withSoftTimeout(
        (async () => {
          const ov = await getConstitutionOverview();
          let articleRes = null;
          if (articleNum) {
            try {
              articleRes = await getConstitutionArticle(articleNum);
            } catch {
              articleRes = null;
            }
          }
          const searchRes =
            !articleRes && searchSnippet
              ? await searchConstitution({ q: searchSnippet, limit: 3 }).catch(() => null)
              : null;
          return { type: "constitution", ov, articleRes, searchRes };
        })()
      )
    );
  }

  if (topics.has("history")) {
    addPage("/history");
    tasks.push(
      withSoftTimeout(
        (async () => {
          let res = await listHistoricalEvents({ limit: 5, search: searchSnippet || undefined });
          if (!(res?.events?.length || res?.items?.length)) {
            res = await listHistoricalEvents({ limit: 5 });
          }
          return { type: "history", res };
        })()
      )
    );
  }

  if (topics.has("institutions")) {
    addPage("/knowledge");
    tasks.push(
      withSoftTimeout(
        listPublicInstitutions({ limit: 4, search: searchSnippet || undefined }).then((res) => ({
          type: "institutions",
          res,
        }))
      )
    );
  }

  if (topics.has("dashboard") || topics.has("economy")) {
    addPage("/dashboard");
    addPage("/explore");
    tasks.push(
      withSoftTimeout(
        Promise.allSettled([
          getDashboardHighlights(6),
          getDashboardCategories(),
          getEconomyOverview(),
          listPublicIndicators({ limit: 8 }),
        ]).then(([hl, cats, econ, inds]) => ({
          type: "dashboard_economy",
          highlights: hl.status === "fulfilled" ? hl.value : [],
          categories: cats.status === "fulfilled" ? cats.value : [],
          economy: econ.status === "fulfilled" ? econ.value : null,
          indicators: inds.status === "fulfilled" ? inds.value?.indicators || [] : [],
        }))
      )
    );
  }

  if (topics.has("politics")) {
    addPage("/politics");
    tasks.push(
      withSoftTimeout(
        getPoliticsOverview().then((res) => ({
          type: "politics",
          res,
        }))
      )
    );
    if (/\b(mp|mps|lok sabha|affidavit|myneta)\b/i.test(message)) {
      tasks.push(
        withSoftTimeout(
          listLokSabhaMps({
            page: 1,
            limit: 4,
            state: matchedState?.name || undefined,
            search: searchSnippet.length >= 3 && !matchedState ? searchSnippet.slice(0, 30) : undefined,
          }).then((res) => ({ type: "myneta_mps", res })),
          3000
        )
      );
    }
    if (/\b(mla|mlas|assembly)\b/i.test(message)) {
      tasks.push(
        withSoftTimeout(
          listMlas({
            page: 1,
            limit: 4,
            state: matchedState?.name || undefined,
            search: searchSnippet.length >= 3 && !matchedState ? searchSnippet.slice(0, 30) : undefined,
          }).then((res) => ({ type: "myneta_mlas", res })),
          3000
        )
      );
    }
    if (/\bmplads\b/i.test(message)) {
      tasks.push(
        withSoftTimeout(
          listMpladsWorks({
            limit: 4,
            state: matchedState?.name || undefined,
          }).then((res) => ({ type: "mplads_works", res })),
          3000
        )
      );
    }
  }

  if (topics.has("manifesto")) {
    addPage("/manifesto");
    addPage("/promises");
    tasks.push(
      withSoftTimeout(
        Promise.allSettled([
          listPublicManifestos({ limit: 4 }),
          listPublicPromises({ limit: 5 }),
          compareManifestos({ limit: 4 }).catch(() => null),
        ]).then(([m, p, c]) => ({
          type: "manifesto",
          manifestos: m.status === "fulfilled" ? m.value?.manifestos || [] : [],
          promises: p.status === "fulfilled" ? p.value?.promises || [] : [],
          comparison: c.status === "fulfilled" ? c.value : null,
        }))
      )
    );
  }

  if (topics.has("fact-check")) {
    addPage("/fact-check");
    tasks.push(
      withSoftTimeout(
        listPublicFactChecks({ limit: 5 }).then((res) => ({
          type: "fact_check",
          res,
        }))
      )
    );
  }

  if (topics.has("rankings")) {
    addPage("/rankings");
    addPage("/comparison");
    tasks.push(
      withSoftTimeout(
        Promise.allSettled([
          listPublicRankings({ limit: 5 }),
          getIndiaGlobalPosition().catch(() => null),
        ]).then(([r, g]) => ({
          type: "rankings",
          rankings: r.status === "fulfilled" ? r.value?.rankings || [] : [],
          globalPosition: g.status === "fulfilled" ? g.value : null,
        }))
      )
    );
  }

  if (topics.has("map") || matchedState) {
    addPage("/india-map");
    tasks.push(
      withSoftTimeout(
        Promise.allSettled([
          getMapOverview(),
          matchedState ? getPublicRegionByCode(matchedState.code).catch(() => null) : Promise.resolve(null),
        ]).then(([ov, region]) => ({
          type: "map",
          overview: ov.status === "fulfilled" ? ov.value : null,
          region: region.status === "fulfilled" ? region.value : null,
        }))
      )
    );
  }

  if (topics.has("environment")) {
    addPage("/aqi");
    tasks.push(
      withSoftTimeout(
        environmentDomainService.getOverview().then((res) => ({
          type: "environment",
          res,
        }))
      )
    );
  }

  if (topics.has("social")) {
    addPage("/explore");
    tasks.push(
      withSoftTimeout(
        Promise.allSettled([
          educationDomainService.getOverview(),
          healthcareDomainService.getOverview(),
        ]).then(([ed, hc]) => ({
          type: "social",
          education: ed.status === "fulfilled" ? ed.value : null,
          healthcare: hc.status === "fulfilled" ? hc.value : null,
        }))
      )
    );
  }

  if (topics.has("technology")) {
    addPage("/technology");
    tasks.push(
      withSoftTimeout(
        getTechnologyOverview().then((res) => ({
          type: "technology",
          res,
        }))
      )
    );
  }

  if (topics.has("news")) {
    addPage("/news");
    tasks.push(
      withSoftTimeout(
        listPublishedNews({ limit: 5 }).then((res) => ({
          type: "news",
          res,
        }))
      )
    );
  }

  if (topics.has("knowledge")) {
    addPage("/knowledge");
    tasks.push(
      withSoftTimeout(
        listPublicArticles({ limit: 4 }).then((res) => ({
          type: "knowledge",
          res,
        }))
      )
    );
  }

  const settled = await Promise.allSettled(tasks);
  let verifiedRecordCount = 0;

  for (const outcome of settled) {
    if (outcome.status !== "fulfilled" || !outcome.value) continue;
    const item = outcome.value;

    if (item.type === "constitution") {
      const counts = item.ov || {};
      lines.push(
        `[CONSTITUTION DB OVERVIEW] Verified provisions in database: ${counts.totalArticles ?? counts.articlesCount ?? 0} articles, ${counts.schedulesCount ?? 0} schedules, ${counts.amendmentsCount ?? 0} amendments.`
      );
      if (item.articleRes?.article || item.articleRes?.provision) {
        const a = item.articleRes.article || item.articleRes.provision;
        verifiedRecordCount += 1;
        lines.push(
          `[VERIFIED ARTICLE ${a.articleNumber}] ${a.title} (Part ${a.partNumber || ""} ${a.partTitle || ""}): ${a.summary || a.plainExplanation || ""}`
        );
        if (a.sourceName) addSource(a.sourceName, a.sourceUrl, "Constitutional provision");
      } else if (item.searchRes?.provisions?.length || item.searchRes?.articles?.length) {
        const list = item.searchRes.provisions || item.searchRes.articles || [];
        for (const p of list.slice(0, 3)) {
          verifiedRecordCount += 1;
          lines.push(`[VERIFIED CONSTITUTION MATCH] Article ${p.articleNumber}: ${p.title} — ${p.summary || ""}`);
          if (p.sourceName) addSource(p.sourceName, p.sourceUrl, "Constitution of India");
        }
      } else if (articleNum) {
        unavailableNotes.push(
          `Article ${articleNum} was not found in the live Constitution database query; explain from standard constitutional reference and direct the user to /constitution-book.`
        );
      }
    }

    if (item.type === "history") {
      const events = item.res?.events || item.res?.items || [];
      if (events.length > 0) {
        for (const ev of events.slice(0, 4)) {
          verifiedRecordCount += 1;
          lines.push(`[VERIFIED HISTORY ${ev.year || ""}] ${ev.title}: ${ev.summary || ""} (Source: ${ev.sourceName || "CIVIQ History"})`);
          if (ev.sourceName) addSource(ev.sourceName, ev.sourceUrl, "CIVIQ History");
        }
      } else {
        unavailableNotes.push("No matching historical database entries returned for this specific query.");
      }
    }

    if (item.type === "institutions") {
      const list = item.res?.institutions || item.res?.items || [];
      for (const inst of list.slice(0, 3)) {
        verifiedRecordCount += 1;
        lines.push(`[VERIFIED INSTITUTION] ${inst.name} (${inst.institutionType || ""}): ${inst.summary || inst.description || ""}`);
        if (inst.sourceName) addSource(inst.sourceName, inst.sourceUrl, "Official Institution Record");
      }
    }

    if (item.type === "dashboard_economy") {
      const seenInd = new Set();
      for (const ind of [...(item.highlights || []), ...(item.indicators || [])].slice(0, 8)) {
        if (!ind?.slug || seenInd.has(ind.slug)) continue;
        seenInd.add(ind.slug);
        verifiedRecordCount += 1;
        lines.push(
          `[VERIFIED INDICATOR] ${ind.name}: ${ind.value ?? "N/A"} ${ind.unit || ""} (${ind.reportingYear || "year unspecified"}, type: ${ind.dataType || "OFFICIAL"}, source: ${ind.sourceName || "CIVIQ Verified"})`
        );
        if (ind.sourceName) addSource(ind.sourceName, ind.sourceUrl, `Reporting year: ${ind.reportingYear || "N/A"}`);
      }
      if (item.categories?.length) {
        const catSummary = item.categories
          .filter((c) => c.indicatorCount > 0)
          .map((c) => `${c.name} (${c.indicatorCount})`)
          .join(", ");
        if (catSummary) lines.push(`[DASHBOARD SECTORS] Active verified indicator sectors: ${catSummary}.`);
      }
      if (item.economy?.highlights?.length) {
        for (const eh of item.economy.highlights.slice(0, 4)) {
          if (seenInd.has(eh.slug)) continue;
          seenInd.add(eh.slug);
          verifiedRecordCount += 1;
          lines.push(
            `[VERIFIED ECONOMY] ${eh.name}: ${eh.value ?? "N/A"} ${eh.unit || ""} (${eh.reportingYear || "year unspecified"}, source: ${eh.sourceName || "Verified Economy"})`
          );
          if (eh.sourceName) addSource(eh.sourceName, eh.sourceUrl, `Reporting year: ${eh.reportingYear || "N/A"}`);
        }
      }
    }

    if (item.type === "politics") {
      const ov = item.res || {};
      lines.push(
        `[POLITICS DB OVERVIEW] Available verified categories: ${(ov.availableCategories || []).join(", ") || "none seeded yet"}.`
      );
      if (Array.isArray(ov.parties)) {
        for (const party of ov.parties.slice(0, 4)) {
          verifiedRecordCount += 1;
          lines.push(`[POLITICAL PARTY] ${party.name} (${party.abbreviation || ""}) — ${party.partyType || "Registered Party"}`);
        }
      }
    }

    if (item.type === "myneta_mps") {
      const mps = item.res?.mps || item.res?.data || [];
      if (mps.length > 0) {
        verifiedRecordCount += mps.length;
        lines.push(
          `[2024 LOK SABHA MPs (MyNeta Affidavit Dataset, total matching: ${item.res.pagination?.total ?? mps.length})]: ` +
            mps
              .slice(0, 4)
              .map(
                (m) =>
                  `${m.name} (${m.party || "Ind"}, ${m.constituency}, ${m.stateOrUt}; declared criminal cases in affidavit: ${m.criminalCases ?? 0})`
              )
              .join(" | ")
        );
        addSource("MyNeta (Association for Democratic Reforms) 2024 Lok Sabha Dataset", "https://nish.space/my_neta/mps/2024", "Self-declared candidate affidavits; cases are not judicial convictions");
      }
    }

    if (item.type === "myneta_mlas") {
      const mlas = item.res?.mlas || item.res?.data || [];
      if (mlas.length > 0) {
        verifiedRecordCount += mlas.length;
        lines.push(
          `[ALL-INDIA MLAs (MyNeta Affidavit Dataset, total matching: ${item.res.pagination?.total ?? mlas.length})]: ` +
            mlas
              .slice(0, 4)
              .map(
                (m) =>
                  `${m.name} (${m.party || "Ind"}, ${m.constituency}, ${m.stateOrUt}; declared criminal cases in affidavit: ${m.criminalCases ?? 0})`
              )
              .join(" | ")
        );
        addSource("MyNeta (Association for Democratic Reforms) All-India MLA Dataset", "https://nish.space/my_neta/mlas", "Covers 31 states/UTs with Legislative Assemblies; 5 UTs have no Legislative Assembly");
      }
    }

    if (item.type === "mplads_works") {
      const works = item.res?.works || item.res?.data || [];
      if (works.length > 0) {
        verifiedRecordCount += works.length;
        lines.push(
          `[MPLADS WORKS (India Elections API)] Sample works: ` +
            works
              .slice(0, 3)
              .map((w) => `${w.workCategory || "Work"} in ${w.constituency || w.stateName || "India"}: ${w.workDescription || ""}`)
              .join(" | ")
        );
        addSource("India Elections MPLADS Open Data", "https://indiaelections.org/api/v1/mplads/works", "MPLADS development works feed");
      }
    }

    if (item.type === "manifesto") {
      if (item.manifestos.length > 0) {
        for (const m of item.manifestos.slice(0, 3)) {
          verifiedRecordCount += 1;
          lines.push(`[VERIFIED MANIFESTO] ${m.title} (${m.politicalParty?.name || "Party"}, ${m.electionYear || ""})`);
          if (m.dataSource?.name) addSource(m.dataSource.name, m.dataSource.website, "Manifesto Source");
        }
      }
      if (item.promises.length > 0) {
        for (const p of item.promises.slice(0, 4)) {
          verifiedRecordCount += 1;
          lines.push(
            `[MANIFESTO PROMISE] "${p.title}" — Implementation: ${p.implementationStatus}, Evidence: ${p.evidenceStatus}`
          );
        }
      }
      if (item.manifestos.length === 0 && item.promises.length === 0) {
        unavailableNotes.push("No published verified manifestos matched in the database for this query.");
      }
    }

    if (item.type === "fact_check") {
      const list = item.res?.factChecks || [];
      for (const fc of list.slice(0, 4)) {
        verifiedRecordCount += 1;
        lines.push(`[VERIFIED FACT-CHECK] Claim: "${fc.claim}" | Verdict: ${fc.verdict} — ${fc.verdictExplanation || ""}`);
        if (fc.dataSource?.name) addSource(fc.dataSource.name, fc.dataSource.website, "Fact-Check Reference");
      }
    }

    if (item.type === "rankings") {
      if (item.globalPosition?.rankings?.length || Array.isArray(item.globalPosition)) {
        const gp = item.globalPosition.rankings || item.globalPosition || [];
        for (const r of gp.slice(0, 4)) {
          verifiedRecordCount += 1;
          lines.push(`[INDIA GLOBAL RANK] ${r.indexName || r.name}: Rank ${r.rank ?? "N/A"}/${r.totalCountries ?? r.coverage ?? ""} (${r.reportingYear || ""})`);
        }
      }
      for (const rk of (item.rankings || []).slice(0, 4)) {
        verifiedRecordCount += 1;
        lines.push(
          `[RANKING INDEX] ${rk.name} by ${rk.publisher || "Verified Publisher"} (${rk.reportingYear || ""}) — scope: ${rk.geographicScope}`
        );
        if (rk.publisher) addSource(rk.publisher, rk.sourceUrl, `Ranking edition ${rk.reportingYear || ""}`);
      }
    }

    if (item.type === "map") {
      if (item.overview?.regionCounts) {
        const rc = item.overview.regionCounts;
        verifiedRecordCount += 1;
        lines.push(
          `[INDIA MAP OVERVIEW] Regions verified: ${rc.STATE} States, ${rc.UNION_TERRITORY} Union Territories, ${rc.DISTRICT} Districts curated.`
        );
      }
      if (item.region?.region) {
        const rg = item.region.region;
        verifiedRecordCount += 1;
        lines.push(`[REGION DETAIL] ${rg.name} (${rg.code}, ${rg.regionType}) — Capital: ${rg.capital || "N/A"}.`);
      }
    }

    if (item.type === "environment" && item.res?.highlights?.length) {
      for (const h of item.res.highlights.slice(0, 4)) {
        verifiedRecordCount += 1;
        lines.push(`[ENVIRONMENT INDICATOR] ${h.name}: ${h.value ?? "N/A"} ${h.unit || ""} (${h.reportingYear || ""})`);
        if (h.sourceName) addSource(h.sourceName, h.sourceUrl, `Reporting year: ${h.reportingYear || "N/A"}`);
      }
    }

    if (item.type === "social") {
      for (const h of (item.education?.highlights || []).slice(0, 3)) {
        verifiedRecordCount += 1;
        lines.push(`[EDUCATION INDICATOR] ${h.name}: ${h.value ?? "N/A"} ${h.unit || ""} (${h.reportingYear || ""})`);
        if (h.sourceName) addSource(h.sourceName, h.sourceUrl, "Education Data");
      }
      for (const h of (item.healthcare?.highlights || []).slice(0, 3)) {
        verifiedRecordCount += 1;
        lines.push(`[HEALTHCARE INDICATOR] ${h.name}: ${h.value ?? "N/A"} ${h.unit || ""} (${h.reportingYear || ""})`);
        if (h.sourceName) addSource(h.sourceName, h.sourceUrl, "Healthcare Data");
      }
    }

    if (item.type === "technology" && item.res) {
      const ov = item.res;
      for (const h of (ov.highlights || []).slice(0, 3)) {
        verifiedRecordCount += 1;
        lines.push(`[TECH INDICATOR] ${h.name}: ${h.value ?? "N/A"} ${h.unit || ""} (${h.reportingYear || ""})`);
        if (h.sourceName) addSource(h.sourceName, h.sourceUrl, "S&T Indicator");
      }
      for (const init of (ov.initiatives || []).slice(0, 3)) {
        verifiedRecordCount += 1;
        lines.push(`[TECH INITIATIVE] ${init.title} (${init.implementingOrganization || ""})`);
        if (init.sourceName) addSource(init.sourceName, init.sourceUrl, "S&T Initiative");
      }
    }

    if (item.type === "news") {
      for (const art of (item.res?.articles || []).slice(0, 4)) {
        verifiedRecordCount += 1;
        lines.push(`[VERIFIED NEWS] ${art.title} (${art.publishedAt ? new Date(art.publishedAt).toISOString().slice(0, 10) : "Recent"}, source: ${art.sourceName || "CIVIQ"})`);
        if (art.sourceName) addSource(art.sourceName, art.sourceUrl, "Verified News Source");
      }
    }

    if (item.type === "knowledge") {
      for (const art of (item.res?.articles || []).slice(0, 3)) {
        verifiedRecordCount += 1;
        lines.push(`[KNOWLEDGE ARTICLE] ${art.title}: ${art.summary || ""}`);
      }
    }
  }

  if (relatedPagesMap.size === 0) {
    addPage("/dashboard");
    addPage("/constitution");
  }

  if (unavailableNotes.length > 0) {
    lines.push("[DATA LIMITATIONS / UNAVAILABLE]", ...unavailableNotes.map((n) => `- ${n}`));
  }

  return {
    summaryText: lines.join("\n"),
    sources: Array.from(sourcesMap.values()).slice(0, 6),
    relatedPages: Array.from(relatedPagesMap.values()).slice(0, 4),
    verifiedRecordCount,
    unavailableNotes,
    usedLocalData: verifiedRecordCount > 0,
  };
}
