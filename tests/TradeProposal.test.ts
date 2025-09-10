import { describe, it, expect, beforeEach } from "vitest";
import { stringUtf8CV, uintCV, tupleCV, listCV, principalCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_ASSET = 101;
const ERR_INVALID_PARTY = 102;
const ERR_INVALID_AMOUNT = 103;
const ERR_INVALID_DURATION = 104;
const ERR_INVALID_THRESHOLD = 105;
const ERR_PROPOSAL_ALREADY_EXISTS = 106;
const ERR_PROPOSAL_NOT_FOUND = 107;
const ERR_INVALID_TIMESTAMP = 108;
const ERR_ESCROW_NOT_SET = 109;
const ERR_INVALID_MIN_AMOUNT = 110;
const ERR_INVALID_MAX_AMOUNT = 111;
const ERR_MAX_PROPOSALS_EXCEEDED = 114;
const ERR_INVALID_UPDATE_PARAM = 113;
const ERR_INVALID_PROPOSAL_TYPE = 115;
const ERR_INVALID_FEE_RATE = 116;
const ERR_INVALID_EXPIRY = 117;
const ERR_INVALID_LOCATION = 118;
const ERR_INVALID_TOKEN = 119;

interface Asset {
  token: string;
  amount: number;
}

interface Proposal {
  description: string;
  proposer: string;
  parties: string[];
  assetsOffered: Asset[];
  assetsRequested: Asset[];
  duration: number;
  threshold: number;
  timestamp: number;
  proposalType: string;
  feeRate: number;
  expiry: number;
  location: string;
  tokenStandard: string;
  status: boolean;
  minAmount: number;
  maxAmount: number;
}

interface ProposalUpdate {
  updateDesc: string;
  updateDuration: number;
  updateThreshold: number;
  updateTimestamp: number;
  updater: string;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class TradeProposalMock {
  state: {
    nextProposalId: number;
    maxProposals: number;
    creationFee: number;
    escrowContract: string | null;
    proposals: Map<number, Proposal>;
    proposalUpdates: Map<number, ProposalUpdate>;
    proposalsByDesc: Map<string, number>;
  } = {
    nextProposalId: 0,
    maxProposals: 1000,
    creationFee: 1000,
    escrowContract: null,
    proposals: new Map(),
    proposalUpdates: new Map(),
    proposalsByDesc: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  stxTransfers: Array<{ amount: number; from: string; to: string | null }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextProposalId: 0,
      maxProposals: 1000,
      creationFee: 1000,
      escrowContract: null,
      proposals: new Map(),
      proposalUpdates: new Map(),
      proposalsByDesc: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.stxTransfers = [];
  }

  setEscrowContract(contractPrincipal: string): Result<boolean> {
    if (this.state.escrowContract !== null) {
      return { ok: false, value: false };
    }
    this.state.escrowContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setCreationFee(newFee: number): Result<boolean> {
    if (!this.state.escrowContract) return { ok: false, value: false };
    this.state.creationFee = newFee;
    return { ok: true, value: true };
  }

  createProposal(
    desc: string,
    parties: string[],
    offered: Asset[],
    requested: Asset[],
    duration: number,
    threshold: number,
    proposalType: string,
    feeRate: number,
    expiry: number,
    location: string,
    tokenStandard: string,
    minAmount: number,
    maxAmount: number
  ): Result<number> {
    if (this.state.nextProposalId >= this.state.maxProposals) return { ok: false, value: ERR_MAX_PROPOSALS_EXCEEDED };
    if (!desc || desc.length > 200) return { ok: false, value: ERR_INVALID_UPDATE_PARAM };
    if (duration <= 0) return { ok: false, value: ERR_INVALID_DURATION };
    if (threshold <= 0 || threshold > 100) return { ok: false, value: ERR_INVALID_THRESHOLD };
    if (!["barter", "exchange", "multi-party"].includes(proposalType)) return { ok: false, value: ERR_INVALID_PROPOSAL_TYPE };
    if (feeRate > 10) return { ok: false, value: ERR_INVALID_FEE_RATE };
    if (expiry <= this.blockHeight) return { ok: false, value: ERR_INVALID_EXPIRY };
    if (!location || location.length > 100) return { ok: false, value: ERR_INVALID_LOCATION };
    if (!["STX", "SIP-10", "NFT"].includes(tokenStandard)) return { ok: false, value: ERR_INVALID_TOKEN };
    if (minAmount <= 0) return { ok: false, value: ERR_INVALID_MIN_AMOUNT };
    if (maxAmount <= 0) return { ok: false, value: ERR_INVALID_MAX_AMOUNT };
    if (offered.some(a => a.amount <= 0)) return { ok: false, value: ERR_INVALID_AMOUNT };
    if (requested.some(a => a.amount <= 0)) return { ok: false, value: ERR_INVALID_AMOUNT };
    if (this.state.proposalsByDesc.has(desc)) return { ok: false, value: ERR_PROPOSAL_ALREADY_EXISTS };
    if (!this.state.escrowContract) return { ok: false, value: ERR_ESCROW_NOT_SET };

    this.stxTransfers.push({ amount: this.state.creationFee, from: this.caller, to: this.state.escrowContract });

    const id = this.state.nextProposalId;
    const proposal: Proposal = {
      description: desc,
      proposer: this.caller,
      parties,
      assetsOffered: offered,
      assetsRequested: requested,
      duration,
      threshold,
      timestamp: this.blockHeight,
      proposalType,
      feeRate,
      expiry,
      location,
      tokenStandard,
      status: true,
      minAmount,
      maxAmount,
    };
    this.state.proposals.set(id, proposal);
    this.state.proposalsByDesc.set(desc, id);
    this.state.nextProposalId++;
    return { ok: true, value: id };
  }

  getProposal(id: number): Proposal | null {
    return this.state.proposals.get(id) || null;
  }

  updateProposal(id: number, updateDesc: string, updateDuration: number, updateThreshold: number): Result<boolean> {
    const proposal = this.state.proposals.get(id);
    if (!proposal) return { ok: false, value: false };
    if (proposal.proposer !== this.caller) return { ok: false, value: false };
    if (!updateDesc || updateDesc.length > 200) return { ok: false, value: false };
    if (updateDuration <= 0) return { ok: false, value: false };
    if (updateThreshold <= 0 || updateThreshold > 100) return { ok: false, value: false };
    if (this.state.proposalsByDesc.has(updateDesc) && this.state.proposalsByDesc.get(updateDesc) !== id) {
      return { ok: false, value: false };
    }

    const updated: Proposal = {
      ...proposal,
      description: updateDesc,
      duration: updateDuration,
      threshold: updateThreshold,
      timestamp: this.blockHeight,
    };
    this.state.proposals.set(id, updated);
    this.state.proposalsByDesc.delete(proposal.description);
    this.state.proposalsByDesc.set(updateDesc, id);
    this.state.proposalUpdates.set(id, {
      updateDesc,
      updateDuration,
      updateThreshold,
      updateTimestamp: this.blockHeight,
      updater: this.caller,
    });
    return { ok: true, value: true };
  }

  getProposalCount(): Result<number> {
    return { ok: true, value: this.state.nextProposalId };
  }

  checkProposalExistence(desc: string): Result<boolean> {
    return { ok: true, value: this.state.proposalsByDesc.has(desc) };
  }
}

describe("TradeProposal", () => {
  let contract: TradeProposalMock;

  beforeEach(() => {
    contract = new TradeProposalMock();
    contract.reset();
  });

  it("creates a proposal successfully", () => {
    contract.setEscrowContract("ST2TEST");
    const result = contract.createProposal(
      "Barter Apples for Oranges",
      ["ST3PARTY"],
      [{ token: "ST1TOKEN", amount: 50 }],
      [{ token: "ST2TOKEN", amount: 60 }],
      30,
      50,
      "barter",
      5,
      100,
      "VillageX",
      "SIP-10",
      10,
      1000
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);

    const proposal = contract.getProposal(0);
    expect(proposal?.description).toBe("Barter Apples for Oranges");
    expect(proposal?.duration).toBe(30);
    expect(proposal?.threshold).toBe(50);
    expect(proposal?.proposalType).toBe("barter");
    expect(proposal?.feeRate).toBe(5);
    expect(proposal?.expiry).toBe(100);
    expect(proposal?.location).toBe("VillageX");
    expect(proposal?.tokenStandard).toBe("SIP-10");
    expect(proposal?.minAmount).toBe(10);
    expect(proposal?.maxAmount).toBe(1000);
    expect(contract.stxTransfers).toEqual([{ amount: 1000, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects duplicate proposal descriptions", () => {
    contract.setEscrowContract("ST2TEST");
    contract.createProposal(
      "Barter Apples for Oranges",
      ["ST3PARTY"],
      [{ token: "ST1TOKEN", amount: 50 }],
      [{ token: "ST2TOKEN", amount: 60 }],
      30,
      50,
      "barter",
      5,
      100,
      "VillageX",
      "SIP-10",
      10,
      1000
    );
    const result = contract.createProposal(
      "Barter Apples for Oranges",
      ["ST4PARTY"],
      [{ token: "ST3TOKEN", amount: 70 }],
      [{ token: "ST4TOKEN", amount: 80 }],
      60,
      60,
      "exchange",
      10,
      200,
      "CityY",
      "NFT",
      20,
      2000
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_PROPOSAL_ALREADY_EXISTS);
  });

  it("rejects proposal creation without escrow contract", () => {
    const result = contract.createProposal(
      "NoEscrow",
      ["ST3PARTY"],
      [{ token: "ST1TOKEN", amount: 50 }],
      [{ token: "ST2TOKEN", amount: 60 }],
      30,
      50,
      "barter",
      5,
      100,
      "VillageX",
      "SIP-10",
      10,
      1000
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_ESCROW_NOT_SET);
  });

  it("rejects invalid duration", () => {
    contract.setEscrowContract("ST2TEST");
    const result = contract.createProposal(
      "InvalidDuration",
      ["ST3PARTY"],
      [{ token: "ST1TOKEN", amount: 50 }],
      [{ token: "ST2TOKEN", amount: 60 }],
      0,
      50,
      "barter",
      5,
      100,
      "VillageX",
      "SIP-10",
      10,
      1000
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_DURATION);
  });

  it("rejects invalid proposal type", () => {
    contract.setEscrowContract("ST2TEST");
    const result = contract.createProposal(
      "InvalidType",
      ["ST3PARTY"],
      [{ token: "ST1TOKEN", amount: 50 }],
      [{ token: "ST2TOKEN", amount: 60 }],
      30,
      50,
      "invalid",
      5,
      100,
      "VillageX",
      "SIP-10",
      10,
      1000
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_PROPOSAL_TYPE);
  });

  it("updates a proposal successfully", () => {
    contract.setEscrowContract("ST2TEST");
    contract.createProposal(
      "OldProposal",
      ["ST3PARTY"],
      [{ token: "ST1TOKEN", amount: 50 }],
      [{ token: "ST2TOKEN", amount: 60 }],
      30,
      50,
      "barter",
      5,
      100,
      "VillageX",
      "SIP-10",
      10,
      1000
    );
    const result = contract.updateProposal(0, "NewProposal", 60, 70);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const proposal = contract.getProposal(0);
    expect(proposal?.description).toBe("NewProposal");
    expect(proposal?.duration).toBe(60);
    expect(proposal?.threshold).toBe(70);
    const update = contract.state.proposalUpdates.get(0);
    expect(update?.updateDesc).toBe("NewProposal");
    expect(update?.updateDuration).toBe(60);
    expect(update?.updateThreshold).toBe(70);
    expect(update?.updater).toBe("ST1TEST");
  });

  it("rejects update for non-existent proposal", () => {
    contract.setEscrowContract("ST2TEST");
    const result = contract.updateProposal(99, "NewProposal", 60, 70);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects update by non-proposer", () => {
    contract.setEscrowContract("ST2TEST");
    contract.createProposal(
      "TestProposal",
      ["ST3PARTY"],
      [{ token: "ST1TOKEN", amount: 50 }],
      [{ token: "ST2TOKEN", amount: 60 }],
      30,
      50,
      "barter",
      5,
      100,
      "VillageX",
      "SIP-10",
      10,
      1000
    );
    contract.caller = "ST3FAKE";
    const result = contract.updateProposal(0, "NewProposal", 60, 70);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("sets creation fee successfully", () => {
    contract.setEscrowContract("ST2TEST");
    const result = contract.setCreationFee(2000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.creationFee).toBe(2000);
    contract.createProposal(
      "TestProposal",
      ["ST3PARTY"],
      [{ token: "ST1TOKEN", amount: 50 }],
      [{ token: "ST2TOKEN", amount: 60 }],
      30,
      50,
      "barter",
      5,
      100,
      "VillageX",
      "SIP-10",
      10,
      1000
    );
    expect(contract.stxTransfers).toEqual([{ amount: 2000, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects creation fee change without escrow contract", () => {
    const result = contract.setCreationFee(2000);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("returns correct proposal count", () => {
    contract.setEscrowContract("ST2TEST");
    contract.createProposal(
      "Proposal1",
      ["ST3PARTY"],
      [{ token: "ST1TOKEN", amount: 50 }],
      [{ token: "ST2TOKEN", amount: 60 }],
      30,
      50,
      "barter",
      5,
      100,
      "VillageX",
      "SIP-10",
      10,
      1000
    );
    contract.createProposal(
      "Proposal2",
      ["ST4PARTY"],
      [{ token: "ST3TOKEN", amount: 70 }],
      [{ token: "ST4TOKEN", amount: 80 }],
      60,
      60,
      "exchange",
      10,
      200,
      "CityY",
      "NFT",
      20,
      2000
    );
    const result = contract.getProposalCount();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
  });

  it("checks proposal existence correctly", () => {
    contract.setEscrowContract("ST2TEST");
    contract.createProposal(
      "TestProposal",
      ["ST3PARTY"],
      [{ token: "ST1TOKEN", amount: 50 }],
      [{ token: "ST2TOKEN", amount: 60 }],
      30,
      50,
      "barter",
      5,
      100,
      "VillageX",
      "SIP-10",
      10,
      1000
    );
    const result = contract.checkProposalExistence("TestProposal");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const result2 = contract.checkProposalExistence("NonExistent");
    expect(result2.ok).toBe(true);
    expect(result2.value).toBe(false);
  });

  it("parses proposal parameters with Clarity types", () => {
    const desc = stringUtf8CV("TestProposal");
    const duration = uintCV(30);
    const threshold = uintCV(50);
    expect(desc.value).toBe("TestProposal");
    expect(duration.value).toEqual(BigInt(30));
    expect(threshold.value).toEqual(BigInt(50));
  });

  it("rejects proposal creation with empty description", () => {
    contract.setEscrowContract("ST2TEST");
    const result = contract.createProposal(
      "",
      ["ST3PARTY"],
      [{ token: "ST1TOKEN", amount: 50 }],
      [{ token: "ST2TOKEN", amount: 60 }],
      30,
      50,
      "barter",
      5,
      100,
      "VillageX",
      "SIP-10",
      10,
      1000
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_UPDATE_PARAM);
  });

  it("rejects proposal creation with max proposals exceeded", () => {
    contract.setEscrowContract("ST2TEST");
    contract.state.maxProposals = 1;
    contract.createProposal(
      "Proposal1",
      ["ST3PARTY"],
      [{ token: "ST1TOKEN", amount: 50 }],
      [{ token: "ST2TOKEN", amount: 60 }],
      30,
      50,
      "barter",
      5,
      100,
      "VillageX",
      "SIP-10",
      10,
      1000
    );
    const result = contract.createProposal(
      "Proposal2",
      ["ST4PARTY"],
      [{ token: "ST3TOKEN", amount: 70 }],
      [{ token: "ST4TOKEN", amount: 80 }],
      60,
      60,
      "exchange",
      10,
      200,
      "CityY",
      "NFT",
      20,
      2000
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_PROPOSALS_EXCEEDED);
  });

  it("sets escrow contract successfully", () => {
    const result = contract.setEscrowContract("ST2TEST");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.escrowContract).toBe("ST2TEST");
  });
});