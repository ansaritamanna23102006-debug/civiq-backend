import Constituency from "../models/Constituency.js";
import Election from "../models/Election.js";
import GovernmentPolicy from "../models/GovernmentPolicy.js";
import ParliamentaryRecord from "../models/ParliamentaryRecord.js";
import PoliticalParty from "../models/PoliticalParty.js";
import PoliticianProfile from "../models/PoliticianProfile.js";
import { listPublicElections } from "./electionService.js";
import { listPublicPolicies } from "./governmentPolicyService.js";
import { listPublicParliamentaryRecords } from "./parliamentaryService.js";
import { listPublicParties } from "./politicalPartyService.js";
import { listPublicPoliticians } from "./politicianService.js";

export async function getPoliticsOverview() {
  const [
    partiesRes,
    representativesRes,
    electionsRes,
    parliamentRes,
    policiesRes,
    verifiedConstCount,
  ] = await Promise.all([
    listPublicParties({ page: 1, limit: 6 }),
    listPublicPoliticians({ page: 1, limit: 6 }),
    listPublicElections({ page: 1, limit: 5 }),
    listPublicParliamentaryRecords({ page: 1, limit: 6 }),
    listPublicPolicies({ page: 1, limit: 6 }),
    Constituency.countDocuments({ isActive: true, verificationStatus: "VERIFIED" }),
  ]);

  const parties = partiesRes.parties;
  const representatives = representativesRes.politicians;
  const latestElections = electionsRes.elections;
  const parliamentaryActivity = parliamentRes.records;
  const governmentPolicies = policiesRes.policies;

  const availableCategories = [];
  if (parties.length > 0) availableCategories.push("POLITICAL_PARTIES");
  if (representatives.length > 0) availableCategories.push("PUBLIC_REPRESENTATIVES");
  if (verifiedConstCount > 0) availableCategories.push("CONSTITUENCIES");
  if (latestElections.length > 0) availableCategories.push("ELECTIONS");
  if (parliamentaryActivity.length > 0) availableCategories.push("PARLIAMENTARY_RECORDS");
  if (governmentPolicies.length > 0) availableCategories.push("GOVERNMENT_POLICIES");

  const dataAvailable = availableCategories.length > 0;

  return {
    parties,
    representatives,
    latestElections,
    parliamentaryActivity,
    governmentPolicies,
    availableCategories,
    dataAvailable,
  };
}

export async function seedPoliticsReference() {
  const counts = await Promise.all([
    PoliticalParty.countDocuments(),
    PoliticianProfile.countDocuments(),
    Constituency.countDocuments(),
    Election.countDocuments(),
    ParliamentaryRecord.countDocuments(),
    GovernmentPolicy.countDocuments(),
  ]);
  return {
    seeded: false,
    note: "No unverified or fabricated political records inserted; add and verify records with primary ECI/Parliament/India Code sources.",
    existingCounts: {
      parties: counts[0],
      politicians: counts[1],
      constituencies: counts[2],
      elections: counts[3],
      parliamentaryRecords: counts[4],
      policies: counts[5],
    },
  };
}
