import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_el_res";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_el_res_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: DataSource } = await import("../src/models/DataSource.js");
const { default: PoliticalParty } = await import("../src/models/PoliticalParty.js");
const { default: Constituency } = await import("../src/models/Constituency.js");
const { default: Election } = await import("../src/models/Election.js");
const { default: ElectionResult } = await import("../src/models/ElectionResult.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 8 — Election Results Module", () => {
  let adminUser;
  let adminToken;
  let userToken;
  let dataSource;
  let partyA;
  let partyB;
  let constituency;
  let election;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      DataSource.syncIndexes(),
      PoliticalParty.syncIndexes(),
      Constituency.syncIndexes(),
      Election.syncIndexes(),
      ElectionResult.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      PoliticalParty.deleteMany({}),
      Constituency.deleteMany({}),
      Election.deleteMany({}),
      ElectionResult.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Result Admin",
      email: "resadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    const normalUser = await User.create({
      fullName: "Result User",
      email: "resuser@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });
    adminToken = signAccessToken(adminUser);
    userToken = signAccessToken(normalUser);

    dataSource = await DataSource.create({
      name: "ECI Statistical Report",
      organization: "Election Commission of India",
      sourceType: "GOVERNMENT",
      website: "https://results.eci.gov.in",
    });

    partyA = await PoliticalParty.create({
      name: "Party One",
      slug: "party-one",
      abbreviation: "P1",
      description: "Test party one",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/p1",
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    partyB = await PoliticalParty.create({
      name: "Party Two",
      slug: "party-two",
      abbreviation: "P2",
      description: "Test party two",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/p2",
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    constituency = await Constituency.create({
      name: "Nagpur",
      slug: "mh-nagpur",
      constituencyCode: "PC-10",
      constituencyType: "LOK_SABHA",
      state: "Maharashtra",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/nagpur",
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    election = await Election.create({
      name: "Lok Sabha 2024",
      slug: "lok-sabha-2024",
      electionType: "LOK_SABHA",
      electionYear: 2024,
      status: "COMPLETED",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/ls-2024",
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      PoliticalParty.deleteMany({}),
      Constituency.deleteMany({}),
      Election.deleteMany({}),
      ElectionResult.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("enforces vote consistency, single winner per constituency-election, duplicate candidate guard, and RBAC", async () => {
    const winnerPayload = {
      election: String(election._id),
      constituency: String(constituency._id),
      candidateName: "Nitin Candidate",
      politicalParty: String(partyA._id),
      partyNameSnapshot: "Party One",
      totalVotes: 650000,
      voteShare: 54.1,
      position: 1,
      winningStatus: "WON",
      marginOfVictory: 137000,
      totalValidVotes: 1200000,
      resultDeclarationDate: "2024-06-04T00:00:00.000Z",
      sourceName: "ECI Form 21E",
      sourceUrl: "https://results.eci.gov.in/nagpur-winner",
      dataSource: String(dataSource._id),
    };

    const userRes = await request(app)
      .post("/api/v1/admin/politics/results")
      .set("Authorization", `Bearer ${userToken}`)
      .send(winnerPayload);
    assert.equal(userRes.status, 403);

    // totalVotes > totalValidVotes rejected
    const badVotesRes = await request(app)
      .post("/api/v1/admin/politics/results")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...winnerPayload, totalVotes: 1300000 });
    assert.equal(badVotesRes.status, 400);

    // position 1 with LOST rejected
    const badWinnerRes = await request(app)
      .post("/api/v1/admin/politics/results")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...winnerPayload, winningStatus: "LOST" });
    assert.equal(badWinnerRes.status, 400);

    const createWinnerRes = await request(app)
      .post("/api/v1/admin/politics/results")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(winnerPayload);
    assert.equal(createWinnerRes.status, 201);

    // Second position 1 in same election + constituency rejected with 409
    const secondWinnerRes = await request(app)
      .post("/api/v1/admin/politics/results")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        ...winnerPayload,
        candidateName: "Second Winner",
        politicalParty: String(partyB._id),
        partyNameSnapshot: "Party Two",
      });
    assert.equal(secondWinnerRes.status, 409);

    // Duplicate candidate (same election + constituency + candidateName) rejected with 409
    const dupCandidateRes = await request(app)
      .post("/api/v1/admin/politics/results")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        ...winnerPayload,
        candidateName: "  nitin candidate ",
        position: 2,
        winningStatus: "RUNNER_UP",
      });
    assert.equal(dupCandidateRes.status, 409);
  });

  it("preserves historical partyNameSnapshot, hides results when parent election/constituency inactive, and protects DataSource", async () => {
    const winnerRes = await request(app)
      .post("/api/v1/admin/politics/results")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        election: String(election._id),
        constituency: String(constituency._id),
        candidateName: "Meera Rao",
        politicalParty: String(partyA._id),
        partyNameSnapshot: "Historical Party One (2024)",
        totalVotes: 600000,
        voteShare: 52.0,
        position: 1,
        winningStatus: "WON",
        totalValidVotes: 1150000,
        sourceName: "ECI Results",
        sourceUrl: "https://results.eci.gov.in/meera",
        dataSource: String(dataSource._id),
      });
    assert.equal(winnerRes.status, 201);
    const resultId = winnerRes.body.data.result._id;

    // Verify result
    const verifyRes = await request(app)
      .patch(`/api/v1/admin/politics/results/${resultId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    assert.equal(verifyRes.status, 200);

    // Query via elections/:slug/results and constituencies/:slug/results
    const elResultsRes = await request(app).get(
      `/api/v1/politics/elections/${election.slug}/results?winnerOnly=true`
    );
    assert.equal(elResultsRes.status, 200);
    assert.equal(elResultsRes.body.data.results.length, 1);
    assert.equal(
      elResultsRes.body.data.results[0].partyNameSnapshot,
      "Historical Party One (2024)"
    );

    const constResultsRes = await request(app).get(
      `/api/v1/politics/constituencies/${constituency.slug}/results`
    );
    assert.equal(constResultsRes.status, 200);
    assert.equal(constResultsRes.body.data.results.length, 1);

    // DataSource deletion blocked while result references it
    const dsDel = await request(app)
      .delete(`/api/v1/admin/data-sources/${dataSource._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(dsDel.status, 409);

    // Rename partyA and check historical snapshot remains unchanged
    await PoliticalParty.findByIdAndUpdate(partyA._id, { name: "Party One Renamed" });
    const detailRes = await request(app).get(`/api/v1/politics/results/${resultId}`);
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.data.result.partyNameSnapshot, "Historical Party One (2024)");

    // Deactivating parent election hides results publicly
    await Election.findByIdAndUpdate(election._id, { isActive: false });
    const hiddenList = await request(app).get("/api/v1/politics/results");
    assert.equal(hiddenList.status, 200);
    assert.equal(hiddenList.body.data.results.length, 0);

    const hiddenDetail = await request(app).get(`/api/v1/politics/results/${resultId}`);
    assert.equal(hiddenDetail.status, 404);

    // Substantive edit resets verification
    const editRes = await request(app)
      .patch(`/api/v1/admin/politics/results/${resultId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ marginOfVictory: 95000 });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.data.result.verificationStatus, "PENDING");

    // Re-activate election, re-verify result, verify DISPUTED hides result, and deactivating constituency hides results across endpoints
    await Election.findByIdAndUpdate(election._id, { isActive: true });
    await request(app)
      .patch(`/api/v1/admin/politics/results/${resultId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "DISPUTED" });
    const disputedList = await request(app).get("/api/v1/politics/results");
    assert.equal(disputedList.status, 200);
    assert.equal(disputedList.body.data.results.length, 0);

    await request(app)
      .patch(`/api/v1/admin/politics/results/${resultId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    // Inactive election also hides constituency/:slug/results
    await Election.findByIdAndUpdate(election._id, { isActive: false });
    const constHiddenByElec = await request(app).get(
      `/api/v1/politics/constituencies/${constituency.slug}/results`
    );
    assert.equal(constHiddenByElec.status, 200);
    assert.equal(constHiddenByElec.body.data.results.length, 0);

    await Election.findByIdAndUpdate(election._id, { isActive: true });
    await Constituency.findByIdAndUpdate(constituency._id, { isActive: false });
    const hiddenByConst = await request(app).get(
      `/api/v1/politics/elections/${election.slug}/results`
    );
    assert.equal(hiddenByConst.status, 200);
    assert.equal(hiddenByConst.body.data.results.length, 0);
  });

  it("supports STATE_ASSEMBLY and multi-winner RAJYA_SABHA, validates vote bounds, and rejects PRESIDENTIAL/LOCAL_BODY results", async () => {
    // 1. STATE_ASSEMBLY single winner + duplicate rejection + mismatch check
    const vsConst = await Constituency.create({
      name: "Pune Cantonment",
      slug: "mh-pune-cantonment",
      constituencyCode: "AC-214",
      constituencyType: "VIDHAN_SABHA",
      state: "Maharashtra",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/ac-214",
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    const assemblyElection = await Election.create({
      name: "Maharashtra Assembly 2024",
      slug: "maharashtra-assembly-2024",
      electionType: "STATE_ASSEMBLY",
      state: "Maharashtra",
      electionYear: 2024,
      status: "COMPLETED",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/mh-2024",
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    // Reject negative votes / out-of-bounds voteShare / constituencyType mismatch
    const negVoteRes = await request(app)
      .post("/api/v1/admin/politics/results")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        election: String(assemblyElection._id),
        constituency: String(vsConst._id),
        candidateName: "Invalid Vote Candidate",
        partyNameSnapshot: "Independent",
        totalVotes: -5,
        position: 1,
        winningStatus: "WON",
        sourceName: "ECI",
        sourceUrl: "https://results.eci.gov.in/bad-votes",
      });
    assert.equal(negVoteRes.status, 400);

    const badShareRes = await request(app)
      .post("/api/v1/admin/politics/results")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        election: String(assemblyElection._id),
        constituency: String(vsConst._id),
        candidateName: "Bad Share Candidate",
        partyNameSnapshot: "Independent",
        totalVotes: 50000,
        voteShare: 105,
        position: 1,
        winningStatus: "WON",
        sourceName: "ECI",
        sourceUrl: "https://results.eci.gov.in/bad-share",
      });
    assert.equal(badShareRes.status, 400);

    const mismatchRes = await request(app)
      .post("/api/v1/admin/politics/results")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        election: String(assemblyElection._id),
        constituency: String(constituency._id),
        candidateName: "Mismatch Candidate",
        partyNameSnapshot: "Party One",
        totalVotes: 50000,
        position: 1,
        winningStatus: "WON",
        sourceName: "ECI",
        sourceUrl: "https://results.eci.gov.in/mismatch",
      });
    assert.equal(mismatchRes.status, 400);

    const vsWinner = await request(app)
      .post("/api/v1/admin/politics/results")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        election: String(assemblyElection._id),
        constituency: String(vsConst._id),
        candidateName: "Assembly Winner",
        partyNameSnapshot: "Party One",
        totalVotes: 82000,
        voteShare: 48.5,
        position: 1,
        winningStatus: "WON",
        sourceName: "ECI",
        sourceUrl: "https://results.eci.gov.in/vs-winner",
      });
    assert.equal(vsWinner.status, 201);

    const dupVsWinner = await request(app)
      .post("/api/v1/admin/politics/results")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        election: String(assemblyElection._id),
        constituency: String(vsConst._id),
        candidateName: "Second Assembly Winner",
        partyNameSnapshot: "Party Two",
        totalVotes: 79000,
        position: 1,
        winningStatus: "WON",
        sourceName: "ECI",
        sourceUrl: "https://results.eci.gov.in/vs-winner-2",
      });
    assert.equal(dupVsWinner.status, 409);

    // 2. RAJYA_SABHA allows multiple winners in the same state representation unit across seatNumber / positions
    const rsConst = await Constituency.create({
      name: "Maharashtra Rajya Sabha Representation",
      slug: "mh-rajya-sabha",
      constituencyCode: "RS-MH",
      constituencyType: "RAJYA_SABHA_REPRESENTATION",
      state: "Maharashtra",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/rs-mh",
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    const rsElection = await Election.create({
      name: "Maharashtra Rajya Sabha Biennial 2024",
      slug: "mh-rajya-sabha-2024",
      electionType: "RAJYA_SABHA",
      state: "Maharashtra",
      electionYear: 2024,
      totalConstituencies: 1,
      totalSeats: 4,
      status: "COMPLETED",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/rs-mh-2024",
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const rsWin1 = await request(app)
      .post("/api/v1/admin/politics/results")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        election: String(rsElection._id),
        constituency: String(rsConst._id),
        candidateName: "RS Seat 1 MP",
        politicalParty: String(partyA._id),
        partyNameSnapshot: "Party One",
        seatNumber: 1,
        electoralUnit: "Maharashtra Biennial Seat 1",
        totalVotes: 44,
        position: 1,
        winningStatus: "WON",
        sourceName: "ECI",
        sourceUrl: "https://eci.gov.in/rs-1",
      });
    assert.equal(rsWin1.status, 201);

    const rsWin2 = await request(app)
      .post("/api/v1/admin/politics/results")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        election: String(rsElection._id),
        constituency: String(rsConst._id),
        candidateName: "RS Seat 2 MP",
        politicalParty: String(partyB._id),
        partyNameSnapshot: "Party Two",
        seatNumber: 2,
        electoralUnit: "Maharashtra Biennial Seat 2",
        totalVotes: 42,
        position: 1,
        winningStatus: "UNCONTESTED",
        sourceName: "ECI",
        sourceUrl: "https://eci.gov.in/rs-2",
      });
    assert.equal(rsWin2.status, 201);

    // Same seatNumber cannot have two winners
    const dupSeatWin = await request(app)
      .post("/api/v1/admin/politics/results")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        election: String(rsElection._id),
        constituency: String(rsConst._id),
        candidateName: "RS Conflicting Seat 1 Winner",
        partyNameSnapshot: "Independent",
        seatNumber: 1,
        electoralUnit: "Maharashtra Biennial Seat 1",
        totalVotes: 41,
        position: 1,
        winningStatus: "WON",
        sourceName: "ECI",
        sourceUrl: "https://eci.gov.in/rs-dup-seat",
      });
    assert.equal(dupSeatWin.status, 409);

    // Multiple candidates can compete for the SAME contested seat (seatNumber 1)
    const rsSeat1RunnerUp = await request(app)
      .post("/api/v1/admin/politics/results")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        election: String(rsElection._id),
        constituency: String(rsConst._id),
        candidateName: "RS Seat 1 Runner Up",
        politicalParty: String(partyB._id),
        partyNameSnapshot: "Party Two",
        seatNumber: 1,
        electoralUnit: "Maharashtra Biennial Seat 1",
        totalVotes: 39,
        position: 2,
        winningStatus: "RUNNER_UP",
        sourceName: "ECI",
        sourceUrl: "https://eci.gov.in/rs-1-runner-up",
      });
    assert.equal(rsSeat1RunnerUp.status, 201);

    // Cannot add competing candidate onto an UNCONTESTED seat (seatNumber 2)
    const uncontestedConflict = await request(app)
      .post("/api/v1/admin/politics/results")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        election: String(rsElection._id),
        constituency: String(rsConst._id),
        candidateName: "RS Seat 2 Invalid Competitor",
        partyNameSnapshot: "Independent",
        seatNumber: 2,
        totalVotes: 10,
        position: 2,
        winningStatus: "LOST",
        sourceName: "ECI",
        sourceUrl: "https://eci.gov.in/rs-2-conflict",
      });
    assert.equal(uncontestedConflict.status, 400);

    // Missing seatNumber rejected for RAJYA_SABHA submissions (winner or runner-up)
    const missingSeatWinner = await request(app)
      .post("/api/v1/admin/politics/results")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        election: String(rsElection._id),
        constituency: String(rsConst._id),
        candidateName: "RS Ambiguous Missing Seat",
        partyNameSnapshot: "Independent",
        totalVotes: 40,
        position: 1,
        winningStatus: "WON",
        sourceName: "ECI",
        sourceUrl: "https://eci.gov.in/rs-missing-seat",
      });
    assert.equal(missingSeatWinner.status, 400);

    // Inconsistent winner status and position (candidate ranking cannot imply seat allocation)
    const rankAsSeatWinner = await request(app)
      .post("/api/v1/admin/politics/results")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        election: String(rsElection._id),
        constituency: String(rsConst._id),
        candidateName: "RS Rank 2 Claiming Win",
        partyNameSnapshot: "Independent",
        seatNumber: 3,
        totalVotes: 40,
        position: 2,
        winningStatus: "WON",
        sourceName: "ECI",
        sourceUrl: "https://eci.gov.in/rs-rank-win",
      });
    assert.equal(rankAsSeatWinner.status, 400);

    // Inconsistent electoralUnit for seatNumber 1 rejected
    const badUnitRes = await request(app)
      .post("/api/v1/admin/politics/results")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        election: String(rsElection._id),
        constituency: String(rsConst._id),
        candidateName: "RS Wrong Unit Candidate",
        partyNameSnapshot: "Independent",
        seatNumber: 1,
        electoralUnit: "Different Unit Name",
        totalVotes: 20,
        position: 3,
        winningStatus: "LOST",
        sourceName: "ECI",
        sourceUrl: "https://eci.gov.in/rs-bad-unit",
      });
    assert.equal(badUnitRes.status, 400);

    // seatNumber exceeding explicit totalSeats (4) rejected even with totalConstituencies = 1
    const overSeatRes = await request(app)
      .post("/api/v1/admin/politics/results")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        election: String(rsElection._id),
        constituency: String(rsConst._id),
        candidateName: "RS Out Of Bounds Seat",
        partyNameSnapshot: "Independent",
        seatNumber: 5,
        totalVotes: 40,
        position: 1,
        winningStatus: "WON",
        sourceName: "ECI",
        sourceUrl: "https://eci.gov.in/rs-over-seat",
      });
    assert.equal(overSeatRes.status, 400);

    // Unsupported STV round/transfer/quota/elimination submissions explicitly rejected with 400
    const stvPayloadRes = await request(app)
      .post("/api/v1/admin/politics/results")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        election: String(rsElection._id),
        constituency: String(rsConst._id),
        candidateName: "RS STV Transfer Candidate",
        partyNameSnapshot: "Party One",
        seatNumber: 3,
        totalVotes: 43,
        position: 1,
        winningStatus: "WON",
        countingMethod: "STV",
        firstPreferenceVotes: 38,
        quota: 41,
        stvRounds: [{ round: 1, transferredVotes: 5, eliminatedAtRound: 2 }],
        sourceName: "ECI",
        sourceUrl: "https://eci.gov.in/rs-stv",
      });
    assert.equal(stvPayloadRes.status, 400);

    // Incomplete result with UNKNOWN status cannot be verified or exposed publicly
    const unknownRes = await request(app)
      .post("/api/v1/admin/politics/results")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        election: String(rsElection._id),
        constituency: String(rsConst._id),
        candidateName: "RS Unknown Status Candidate",
        partyNameSnapshot: "Independent",
        seatNumber: 3,
        totalVotes: 15,
        position: 2,
        winningStatus: "UNKNOWN",
        sourceName: "ECI",
        sourceUrl: "https://eci.gov.in/rs-unknown",
      });
    assert.equal(unknownRes.status, 201);
    const verifyUnknown = await request(app)
      .patch(`/api/v1/admin/politics/results/${unknownRes.body.data.result._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    assert.equal(verifyUnknown.status, 400);

    // Legacy/incomplete RAJYA_SABHA document missing seatNumber is rejected on verify and excluded from public endpoints
    const legacyIncomplete = await ElectionResult.create({
      election: rsElection._id,
      constituency: rsConst._id,
      candidateName: "Legacy Incomplete RS Result",
      partyNameSnapshot: "Independent",
      totalVotes: 30,
      position: 2,
      winningStatus: "LOST",
      seatNumber: null,
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/rs-legacy-incomplete",
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    const pubIncompleteDetail = await request(app).get(
      `/api/v1/politics/results/${legacyIncomplete._id}`
    );
    assert.equal(pubIncompleteDetail.status, 404);

    await request(app)
      .patch(`/api/v1/admin/politics/results/${rsWin1.body.data.result._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    await request(app)
      .patch(`/api/v1/admin/politics/results/${rsWin2.body.data.result._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    await request(app)
      .patch(`/api/v1/admin/politics/results/${rsSeat1RunnerUp.body.data.result._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    const rsPubWinners = await request(app).get(
      `/api/v1/politics/elections/${rsElection.slug}/results?winnerOnly=true`
    );
    assert.equal(rsPubWinners.status, 200);
    assert.equal(rsPubWinners.body.data.results.length, 2);

    const rsPubAll = await request(app).get(
      `/api/v1/politics/elections/${rsElection.slug}/results`
    );
    assert.equal(rsPubAll.status, 200);
    assert.equal(rsPubAll.body.data.results.length, 3);
    assert.ok(rsPubAll.body.data.results.every((r) => r.seatNumber >= 1 && r.winningStatus !== "UNKNOWN"));

    // 3. PRESIDENTIAL and LOCAL_BODY explicitly rejected with 400 rather than misrepresenting units
    for (const unsupportedType of ["PRESIDENTIAL", "LOCAL_BODY", "OTHER"]) {
      const unsupportedElec = await Election.create({
        name: `${unsupportedType} Election 2024`,
        slug: `${unsupportedType.toLowerCase()}-election-2024`,
        electionType: unsupportedType,
        electionYear: 2024,
        status: "COMPLETED",
        sourceName: "ECI",
        sourceUrl: `https://eci.gov.in/${unsupportedType.toLowerCase()}`,
        isActive: true,
        verificationStatus: "VERIFIED",
        verifiedBy: adminUser._id,
        verifiedAt: new Date(),
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      });

      const rejectRes = await request(app)
        .post("/api/v1/admin/politics/results")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          election: String(unsupportedElec._id),
          constituency: String(constituency._id),
          candidateName: "Unsupported Result Candidate",
          partyNameSnapshot: "Independent",
          totalVotes: 100,
          position: 1,
          winningStatus: "WON",
          sourceName: "ECI",
          sourceUrl: "https://eci.gov.in/unsupported",
        });
      assert.equal(rejectRes.status, 400);
    }
  });

  it("validates Rajya Sabha seatNumber against explicit totalSeats independently of totalConstituencies, including 4 winners on 1 constituency and unconfigured totalSeats", async () => {
    const rsConst = await Constituency.create({
      name: "Karnataka Rajya Sabha Representation",
      slug: "ka-rajya-sabha",
      constituencyCode: "RS-KA",
      constituencyType: "RAJYA_SABHA_REPRESENTATION",
      state: "Karnataka",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/rs-ka",
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    // A single state-representation constituency (totalConstituencies: 1) with 4 available seats (totalSeats: 4)
    const fourSeatElecRes = await request(app)
      .post("/api/v1/admin/politics/elections")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Karnataka Rajya Sabha Biennial 2024",
        electionType: "RAJYA_SABHA",
        state: "Karnataka",
        electionYear: 2024,
        totalConstituencies: 1,
        totalSeats: 4,
        status: "COMPLETED",
        sourceName: "ECI",
        sourceUrl: "https://eci.gov.in/ka-rs-2024",
      });
    assert.equal(fourSeatElecRes.status, 201);
    const fourSeatElec = fourSeatElecRes.body.data.election;
    await request(app)
      .patch(`/api/v1/admin/politics/elections/${fourSeatElec._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    // Four distinct winners with seat numbers 1, 2, 3, and 4 all succeed
    for (const seat of [1, 2, 3, 4]) {
      const winRes = await request(app)
        .post("/api/v1/admin/politics/results")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          election: String(fourSeatElec._id),
          constituency: String(rsConst._id),
          candidateName: `Karnataka RS Winner ${seat}`,
          politicalParty: String(seat % 2 === 1 ? partyA._id : partyB._id),
          partyNameSnapshot: seat % 2 === 1 ? "Party One" : "Party Two",
          seatNumber: seat,
          electoralUnit: `Karnataka Seat ${seat}`,
          totalVotes: 48 - seat,
          position: 1,
          winningStatus: "WON",
          sourceName: "ECI",
          sourceUrl: `https://eci.gov.in/ka-rs-win-${seat}`,
        });
      assert.equal(winRes.status, 201);
      const verifyWin = await request(app)
        .patch(`/api/v1/admin/politics/results/${winRes.body.data.result._id}/verify`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ verificationStatus: "VERIFIED" });
      assert.equal(verifyWin.status, 200);
    }

    // Duplicate winner for an existing seat (seat 2) rejected with 409
    const dupSeat2 = await request(app)
      .post("/api/v1/admin/politics/results")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        election: String(fourSeatElec._id),
        constituency: String(rsConst._id),
        candidateName: "Karnataka RS Duplicate Seat 2 Winner",
        partyNameSnapshot: "Independent",
        seatNumber: 2,
        totalVotes: 40,
        position: 1,
        winningStatus: "WON",
        sourceName: "ECI",
        sourceUrl: "https://eci.gov.in/ka-rs-dup-2",
      });
    assert.equal(dupSeat2.status, 409);

    // Seat number 5 above explicit totalSeats (4) rejected with 400
    const seat5Reject = await request(app)
      .post("/api/v1/admin/politics/results")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        election: String(fourSeatElec._id),
        constituency: String(rsConst._id),
        candidateName: "Karnataka RS Seat 5 Overflow",
        partyNameSnapshot: "Independent",
        seatNumber: 5,
        totalVotes: 42,
        position: 1,
        winningStatus: "WON",
        sourceName: "ECI",
        sourceUrl: "https://eci.gov.in/ka-rs-seat-5",
      });
    assert.equal(seat5Reject.status, 400);

    const fourWinnersPub = await request(app).get(
      `/api/v1/politics/elections/${fourSeatElec.slug}/results?winnerOnly=true`
    );
    assert.equal(fourWinnersPub.status, 200);
    assert.equal(fourWinnersPub.body.data.results.length, 4);

    // When no totalSeats is configured (even with totalConstituencies: 1), valid positive seat numbers like 5 are accepted
    const unconfiguredElecRes = await request(app)
      .post("/api/v1/admin/politics/elections")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Tamil Nadu Rajya Sabha Biennial 2024",
        electionType: "RAJYA_SABHA",
        state: "Tamil Nadu",
        electionYear: 2024,
        totalConstituencies: 1,
        status: "COMPLETED",
        sourceName: "ECI",
        sourceUrl: "https://eci.gov.in/tn-rs-2024",
      });
    assert.equal(unconfiguredElecRes.status, 201);
    const unconfiguredElec = unconfiguredElecRes.body.data.election;

    const tnConst = await Constituency.create({
      name: "Tamil Nadu Rajya Sabha Representation",
      slug: "tn-rajya-sabha",
      constituencyCode: "RS-TN",
      constituencyType: "RAJYA_SABHA_REPRESENTATION",
      state: "Tamil Nadu",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/rs-tn",
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const seat5Allowed = await request(app)
      .post("/api/v1/admin/politics/results")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        election: String(unconfiguredElec._id),
        constituency: String(tnConst._id),
        candidateName: "TN RS Seat 5 Winner",
        partyNameSnapshot: "Party One",
        seatNumber: 5,
        totalVotes: 38,
        position: 1,
        winningStatus: "WON",
        sourceName: "ECI",
        sourceUrl: "https://eci.gov.in/tn-rs-5",
      });
    assert.equal(seat5Allowed.status, 201);
  });
});
