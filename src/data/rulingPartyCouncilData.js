export const RULING_PARTY_SOURCE_DOC = Object.freeze({
  filename: "CRP.pdf",
  publicPath: "/CRP.pdf",
  title: "LIST OF COUNCIL OF MINISTERS WITH PORTFOLIOS",
  reportedAsOf: "2026-11-30",
  displayDate: "30.11.2026",
  totalPages: 5,
  sourceCategory: "OFFICIAL_PORTFOLIO_ROSTER",
  attributionNotice:
    "Information based on the supplied document (CRP.pdf), published/reported as of 30.11.2026.",
  scopeLimitations: [
    "CRP.pdf is an official portfolio roster listing the Prime Minister, 29 Cabinet Ministers, 5 Ministers of State (Independent Charge), and 32 Ministers of State as on 30.11.2026.",
    "CRP.pdf does not list individual ministers' party tags inside its tables, party ideology, manifesto pledges, organizational office-bearers, electoral seat totals, or external URLs.",
    "Party identification (Bharatiya Janata Party) and coalition context (NDA) come from verified existing Perspective Prism political records linked alongside the 30.11.2026 document.",
  ],
});

export const RULING_PARTY_DESIGNATION = Object.freeze({
  partyId: "bjp",
  partySlugs: ["bjp", "bharatiya-janata-party"],
  partyName: "Bharatiya Janata Party",
  abbreviation: "BJP",
  coalitionName: "National Democratic Alliance (NDA)",
  designationType: "CURRENT_RULING_PARTY_AS_OF_REPORT_DATE",
  effectiveTerm: "18th Lok Sabha (June 2024 – present)",
  reportedAsOf: "2026-11-30",
  isPermanentHardcodedStatus: false,
  note: "Designated as the current leading party of the ruling NDA Union Government as reported on 30.11.2026; subject to updates following future elections or constitutional changes without removing historical records.",
});

export const CRP_REVISION_NOTES = Object.freeze([
  {
    noteNumber: 1,
    effectiveDate: "2024-07-02",
    displayDate: "02.07.2024",
    text: "Incorporates change in the name of the Minister of State (Independent Charge) at S.No. 4 (as on 02.07.2024).",
    page: 5,
  },
  {
    noteNumber: 2,
    effectiveDate: "2025-11-25",
    displayDate: "25.11.2025",
    text: "Incorporates change in the name of the Minister of State at S.No. 13 (as on 25.11.2025).",
    page: 5,
  },
]);

export const CRP_PRIME_MINISTER = Object.freeze({
  serialNo: 1,
  category: "PRIME_MINISTER",
  categoryLabel: "Prime Minister",
  name: "Shri Narendra Modi",
  portfolios: [
    "Prime Minister",
    "Ministry of Personnel, Public Grievances and Pensions",
    "Department of Atomic Energy",
    "Department of Space",
    "All important policy issues",
    "All other portfolios not allocated to any Minister",
  ],
  page: 1,
});

export const CRP_CABINET_MINISTERS = Object.freeze([
  {
    serialNo: 1,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Shri Raj Nath Singh",
    portfolios: ["Minister of Defence"],
    page: 1,
  },
  {
    serialNo: 2,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Shri Amit Shah",
    portfolios: ["Minister of Home Affairs", "Minister of Cooperation"],
    page: 1,
  },
  {
    serialNo: 3,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Shri Nitin Jairam Gadkari",
    portfolios: ["Minister of Road Transport and Highways"],
    page: 1,
  },
  {
    serialNo: 4,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Shri Jagat Prakash Nadda",
    portfolios: ["Minister of Health and Family Welfare", "Minister of Chemicals and Fertilizers"],
    page: 1,
  },
  {
    serialNo: 5,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Shri Shivraj Singh Chouhan",
    portfolios: ["Minister of Agriculture and Farmers Welfare", "Minister of Rural Development"],
    page: 1,
  },
  {
    serialNo: 6,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Smt. Nirmala Sitharaman",
    portfolios: ["Minister of Finance", "Minister of Corporate Affairs"],
    page: 1,
  },
  {
    serialNo: 7,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Dr. Subrahmanyam Jaishankar",
    portfolios: ["Minister of External Affairs"],
    page: 1,
  },
  {
    serialNo: 8,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Shri Manohar Lal",
    portfolios: ["Minister of Housing and Urban Affairs", "Minister of Power"],
    page: 1,
  },
  {
    serialNo: 9,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Shri H. D. Kumaraswamy",
    portfolios: ["Minister of Heavy Industries", "Minister of Steel"],
    page: 1,
  },
  {
    serialNo: 10,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Shri Piyush Goyal",
    portfolios: ["Minister of Commerce and Industry"],
    page: 1,
  },
  {
    serialNo: 11,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Shri Jitan Ram Manjhi",
    portfolios: ["Minister of Micro, Small and Medium Enterprises"],
    page: 1,
  },
  {
    serialNo: 12,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Shri Rajiv Ranjan Singh alias Lalan Singh",
    portfolios: ["Minister of Panchayati Raj", "Minister of Fisheries, Animal Husbandry and Dairying"],
    page: 1,
  },
  {
    serialNo: 13,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Shri Sarbananda Sonowal",
    portfolios: ["Minister of Ports, Shipping and Waterways"],
    page: 1,
  },
  {
    serialNo: 14,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Dr. Virendra Kumar",
    portfolios: ["Minister of Social Justice and Empowerment"],
    page: 1,
  },
  {
    serialNo: 15,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Shri Kinjarapu Rammohan Naidu",
    portfolios: ["Minister of Civil Aviation"],
    page: 1,
  },
  {
    serialNo: 16,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Shri Pralhad Joshi",
    portfolios: [
      "Minister of Consumer Affairs, Food and Public Distribution",
      "Minister of New and Renewable Energy",
      "Minister of Education",
    ],
    page: 1,
  },
  {
    serialNo: 17,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Shri Jual Oram",
    portfolios: ["Minister of Tribal Affairs"],
    page: 1,
  },
  {
    serialNo: 18,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Shri Giriraj Singh",
    portfolios: ["Minister of Textiles"],
    page: 2,
  },
  {
    serialNo: 19,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Shri Ashwini Vaishnaw",
    portfolios: [
      "Minister of Railways",
      "Minister of Information and Broadcasting",
      "Minister of Electronics and Information Technology",
    ],
    page: 2,
  },
  {
    serialNo: 20,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Shri Jyotiraditya M. Scindia",
    portfolios: [
      "Minister of Communications",
      "Minister of Development of North Eastern Region",
    ],
    page: 2,
  },
  {
    serialNo: 21,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Shri Bhupender Yadav",
    portfolios: ["Minister of Environment, Forest and Climate Change"],
    page: 2,
  },
  {
    serialNo: 22,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Shri Gajendra Singh Shekhawat",
    portfolios: ["Minister of Culture", "Minister of Tourism"],
    page: 2,
  },
  {
    serialNo: 23,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Smt. Annpurna Devi",
    portfolios: ["Minister of Women and Child Development"],
    page: 2,
  },
  {
    serialNo: 24,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Shri Kiren Rijiju",
    portfolios: ["Minister of Parliamentary Affairs", "Minister of Minority Affairs"],
    page: 2,
  },
  {
    serialNo: 25,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Shri Hardeep Singh Puri",
    portfolios: ["Minister of Petroleum and Natural Gas"],
    page: 2,
  },
  {
    serialNo: 26,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Dr. Mansukh Mandaviya",
    portfolios: ["Minister of Labour and Employment", "Minister of Youth Affairs and Sports"],
    page: 2,
  },
  {
    serialNo: 27,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Shri G. Kishan Reddy",
    portfolios: ["Minister of Coal", "Minister of Mines"],
    page: 2,
  },
  {
    serialNo: 28,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Shri Chirag Paswan",
    portfolios: ["Minister of Food Processing Industries"],
    page: 2,
  },
  {
    serialNo: 29,
    category: "CABINET_MINISTER",
    categoryLabel: "Cabinet Minister",
    name: "Shri C R Patil",
    portfolios: ["Minister of Jal Shakti"],
    page: 2,
  },
]);

export const CRP_MOS_INDEPENDENT_CHARGE = Object.freeze([
  {
    serialNo: 1,
    category: "MOS_INDEPENDENT_CHARGE",
    categoryLabel: "Minister of State (Independent Charge)",
    name: "Rao Inderjit Singh",
    portfolios: [
      "Minister of State (Independent Charge) of the Ministry of Statistics and Programme Implementation",
      "Minister of State (Independent Charge) of the Ministry of Planning",
      "Minister of State in the Ministry of Culture",
    ],
    page: 2,
  },
  {
    serialNo: 2,
    category: "MOS_INDEPENDENT_CHARGE",
    categoryLabel: "Minister of State (Independent Charge)",
    name: "Dr. Jitendra Singh",
    portfolios: [
      "Minister of State (Independent Charge) of the Ministry of Science and Technology",
      "Minister of State (Independent Charge) of the Ministry of Earth Sciences",
      "Minister of State in the Prime Minister's Office",
      "Minister of State in the Ministry of Personnel, Public Grievances and Pensions",
      "Minister of State in the Department of Atomic Energy",
      "Minister of State in the Department of Space",
    ],
    page: 2,
  },
  {
    serialNo: 3,
    category: "MOS_INDEPENDENT_CHARGE",
    categoryLabel: "Minister of State (Independent Charge)",
    name: "Shri Arjun Ram Meghwal",
    portfolios: [
      "Minister of State (Independent Charge) of the Ministry of Law and Justice",
      "Minister of State in the Ministry of Parliamentary Affairs",
    ],
    page: 3,
  },
  {
    serialNo: 4,
    category: "MOS_INDEPENDENT_CHARGE",
    categoryLabel: "Minister of State (Independent Charge)",
    name: "Shri Prataprao Jadhav",
    portfolios: [
      "Minister of State (Independent Charge) of the Ministry of Ayush",
      "Minister of State in the Ministry of Health and Family Welfare",
    ],
    page: 3,
  },
  {
    serialNo: 5,
    category: "MOS_INDEPENDENT_CHARGE",
    categoryLabel: "Minister of State (Independent Charge)",
    name: "Shri Jayant Chaudhary",
    portfolios: [
      "Minister of State (Independent Charge) of the Ministry of Skill Development and Entrepreneurship",
      "Minister of State in the Ministry of Education",
    ],
    page: 3,
  },
]);

export const CRP_MINISTERS_OF_STATE = Object.freeze([
  {
    serialNo: 1,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Shri Jitin Prasada",
    portfolios: [
      "Minister of State in the Ministry of Commerce and Industry",
      "Minister of State in the Ministry of Electronics and Information Technology",
    ],
    page: 3,
  },
  {
    serialNo: 2,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Shri Shripad Yesso Naik",
    portfolios: [
      "Minister of State in the Ministry of Power",
      "Minister of State in the Ministry of New and Renewable Energy",
    ],
    page: 3,
  },
  {
    serialNo: 3,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Shri Pankaj Chaudhary",
    portfolios: ["Minister of State in the Ministry of Finance"],
    page: 3,
  },
  {
    serialNo: 4,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Shri Krishan Pal",
    portfolios: ["Minister of State in the Ministry of Cooperation"],
    page: 3,
  },
  {
    serialNo: 5,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Shri Ramdas Athawale",
    portfolios: ["Minister of State in the Ministry of Social Justice and Empowerment"],
    page: 3,
  },
  {
    serialNo: 6,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Shri Ram Nath Thakur",
    portfolios: ["Minister of State in the Ministry of Agriculture and Farmers Welfare"],
    page: 3,
  },
  {
    serialNo: 7,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Shri Nityanand Rai",
    portfolios: ["Minister of State in the Ministry of Home Affairs"],
    page: 3,
  },
  {
    serialNo: 8,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Smt. Anupriya Patel",
    portfolios: [
      "Minister of State in the Ministry of Health and Family Welfare",
      "Minister of State in the Ministry of Chemicals and Fertilizers",
    ],
    page: 3,
  },
  {
    serialNo: 9,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Shri V. Somanna",
    portfolios: [
      "Minister of State in the Ministry of Jal Shakti",
      "Minister of State in the Ministry of Railways",
    ],
    page: 3,
  },
  {
    serialNo: 10,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Dr. Chandra Sekhar Pemmasani",
    portfolios: [
      "Minister of State in the Ministry of Rural Development",
      "Minister of State in the Ministry of Communications",
    ],
    page: 3,
  },
  {
    serialNo: 11,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Prof. S. P. Singh Baghel",
    portfolios: [
      "Minister of State in the Ministry of Fisheries, Animal Husbandry and Dairying",
      "Minister of State in the Ministry of Panchayati Raj",
    ],
    page: 3,
  },
  {
    serialNo: 12,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Sushri Shobha Karandlaje",
    portfolios: [
      "Minister of State in the Ministry of Micro, Small and Medium Enterprises",
      "Minister of State in the Ministry of Labour and Employment",
    ],
    page: 4,
  },
  {
    serialNo: 13,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Shri Kirti Vardhan Singh",
    portfolios: [
      "Minister of State in the Ministry of Environment, Forest and Climate Change",
      "Minister of State in the Ministry of External Affairs",
    ],
    page: 4,
  },
  {
    serialNo: 14,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Shri Shantanu Thakur",
    portfolios: ["Minister of State in the Ministry of Ports, Shipping and Waterways"],
    page: 4,
  },
  {
    serialNo: 15,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Shri Suresh Gopi",
    portfolios: [
      "Minister of State in the Ministry of Petroleum and Natural Gas",
      "Minister of State in the Ministry of Tourism",
    ],
    page: 4,
  },
  {
    serialNo: 16,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Shri Ajay Tamta",
    portfolios: ["Minister of State in the Ministry of Road Transport and Highways"],
    page: 4,
  },
  {
    serialNo: 17,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Shri Bandi Sanjay Kumar",
    portfolios: ["Minister of State in the Ministry of Home Affairs"],
    page: 4,
  },
  {
    serialNo: 18,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Shri Kamlesh Paswan",
    portfolios: ["Minister of State in the Ministry of Rural Development"],
    page: 4,
  },
  {
    serialNo: 19,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Shri Bhagirath Choudhary",
    portfolios: ["Minister of State in the Ministry of Agriculture and Farmers Welfare"],
    page: 4,
  },
  {
    serialNo: 20,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Shri Satish Chandra Dubey",
    portfolios: [
      "Minister of State in the Ministry of Coal",
      "Minister of State in the Ministry of Mines",
    ],
    page: 4,
  },
  {
    serialNo: 21,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Shri Sanjay Seth",
    portfolios: ["Minister of State in the Ministry of Defence"],
    page: 4,
  },
  {
    serialNo: 22,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Shri Durgadas Uikey",
    portfolios: ["Minister of State in the Ministry of Tribal Affairs"],
    page: 4,
  },
  {
    serialNo: 23,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Smt. Raksha Nikhil Khadse",
    portfolios: ["Minister of State in the Ministry of Youth Affairs and Sports"],
    page: 4,
  },
  {
    serialNo: 24,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Shri Sukanta Majumdar",
    portfolios: [
      "Minister of State in the Ministry of Education",
      "Minister of State in the Ministry of Development of North Eastern Region",
    ],
    page: 4,
  },
  {
    serialNo: 25,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Smt. Savitri Thakur",
    portfolios: ["Minister of State in the Ministry of Women and Child Development"],
    page: 4,
  },
  {
    serialNo: 26,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Shri Tokhan Sahu",
    portfolios: ["Minister of State in the Ministry of Housing and Urban Affairs"],
    page: 4,
  },
  {
    serialNo: 27,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Shri Raj Bhushan Choudhary",
    portfolios: ["Minister of State in the Ministry of Jal Shakti"],
    page: 4,
  },
  {
    serialNo: 28,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Shri Bhupathi Raju Srinivasa Varma",
    portfolios: [
      "Minister of State in the Ministry of Heavy Industries",
      "Minister of State in the Ministry of Steel",
    ],
    page: 4,
  },
  {
    serialNo: 29,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Shri Harsh Malhotra",
    portfolios: [
      "Minister of State in the Ministry of Corporate Affairs",
      "Minister of State in the Ministry of Road Transport and Highways",
    ],
    page: 4,
  },
  {
    serialNo: 30,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Smt. Nimuben Jayantibhai Bambhaniya",
    portfolios: [
      "Minister of State in the Ministry of Consumer Affairs, Food and Public Distribution",
    ],
    page: 5,
  },
  {
    serialNo: 31,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Shri Murlidhar Mohol",
    portfolios: [
      "Minister of State in the Ministry of Cooperation",
      "Minister of State in the Ministry of Civil Aviation",
    ],
    page: 5,
  },
  {
    serialNo: 32,
    category: "MINISTER_OF_STATE",
    categoryLabel: "Minister of State",
    name: "Shri Pabitra Margherita",
    portfolios: [
      "Minister of State in the Ministry of External Affairs",
      "Minister of State in the Ministry of Textiles",
    ],
    page: 5,
  },
]);

export const ALL_CRP_MINISTERS = Object.freeze([
  CRP_PRIME_MINISTER,
  ...CRP_CABINET_MINISTERS,
  ...CRP_MOS_INDEPENDENT_CHARGE,
  ...CRP_MINISTERS_OF_STATE,
]);

export function isRulingPartyRecord(party) {
  if (!party || typeof party !== "object") return false;
  const slug = String(party.slug || party.id || "").trim().toLowerCase();
  const abbr = String(party.abbreviation || party.abbr || "").trim().toUpperCase();
  const name = String(party.name || "").trim().toLowerCase();
  return (
    RULING_PARTY_DESIGNATION.partySlugs.includes(slug) ||
    abbr === RULING_PARTY_DESIGNATION.abbreviation ||
    name === RULING_PARTY_DESIGNATION.partyName.toLowerCase()
  );
}

export function getRulingPartySummaryCounts() {
  return {
    primeMinister: 1,
    cabinetMinisters: CRP_CABINET_MINISTERS.length,
    ministersOfStateIndependentCharge: CRP_MOS_INDEPENDENT_CHARGE.length,
    ministersOfState: CRP_MINISTERS_OF_STATE.length,
    totalMembers: ALL_CRP_MINISTERS.length,
  };
}

export function searchRulingPartyCouncil(query = "", limit = 8) {
  const tokens = String(query || "")
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .split(/\s+/)
    .filter(
      (t) =>
        t.length >= 3 &&
        ![
          "who",
          "what",
          "which",
          "the",
          "india",
          "current",
          "ruling",
          "party",
          "minister",
          "ministry",
          "union",
          "government",
          "tell",
          "about",
          "does",
          "available",
          "portfolios",
          "portfolio",
        ].includes(t)
    );

  if (tokens.length === 0) {
    return ALL_CRP_MINISTERS.slice(0, limit);
  }

  const scored = ALL_CRP_MINISTERS.map((member) => {
    const haystack = `${member.name} ${member.categoryLabel} ${member.portfolios.join(" ")}`.toLowerCase();
    const score = tokens.reduce((acc, tok) => (haystack.includes(tok) ? acc + 1 : acc), 0);
    return { member, score };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    return ALL_CRP_MINISTERS.slice(0, Math.min(limit, 6));
  }

  return scored.slice(0, limit).map((entry) => entry.member);
}
