import { Interface } from 'ethers';
import { describe, expect, it } from 'vitest';
import { VOTACHAIN_LEDGER_ABI } from './ledger-abi.js';

/**
 * Guards the ledger ABI contract: tuple-returning reads must carry full
 * `components` (ethers v6 rejects bare `returns (tuple[])` with
 * "Invalid Fragment" and cannot decode them). Offline, no RPC.
 */
describe('VOTACHAIN_LEDGER_ABI', () => {
  const record = {
    proposalId: '0x' + '11'.repeat(32),
    voter: '0xc1E8a94800A99921379f6c88a934Dffc137495C1',
    choiceCommitment: '0x' + '22'.repeat(32),
    nonce: '0x' + '33'.repeat(32),
    choice: 1,
    salt: '0x' + '44'.repeat(32),
    revealed: true,
    submittedAt: 1795485531,
    revealedAt: 1795485599,
  };

  it('builds an ethers Interface with all expected functions', () => {
    const iface = new Interface(VOTACHAIN_LEDGER_ABI);
    for (const name of ['submitVote', 'voteCount', 'getVotes', 'getVote', 'hasVoted', 'proposals']) {
      expect(iface.hasFunction(name)).toBe(true);
    }
  });

  it('encodes submitVote (write path unchanged)', () => {
    const iface = new Interface(VOTACHAIN_LEDGER_ABI);
    const data = iface.encodeFunctionData('submitVote', [
      record.proposalId,
      record.choiceCommitment,
      record.nonce,
      27,
      '0x' + 'aa'.repeat(32),
      '0x' + 'bb'.repeat(32),
    ]);
    expect(data.startsWith('0x')).toBe(true);
    expect(data.length).toBeGreaterThan(10);
  });

  it('round-trips getVote through encode/decode (read path)', () => {
    const iface = new Interface(VOTACHAIN_LEDGER_ABI);
    const encoded = iface.encodeFunctionResult('getVote', [[
      record.proposalId,
      record.voter,
      record.choiceCommitment,
      record.nonce,
      record.choice,
      record.salt,
      record.revealed,
      record.submittedAt,
      record.revealedAt,
    ]]);
    const [decoded] = iface.decodeFunctionResult('getVote', encoded) as unknown as [
      Record<string, unknown>,
    ];
    expect(String(decoded['voter']).toLowerCase()).toBe(record.voter.toLowerCase());
    expect(decoded['choice']).toBe(BigInt(record.choice));
    expect(decoded['revealed']).toBe(record.revealed);
  });

  it('round-trips getVotes array through encode/decode', () => {
    const iface = new Interface(VOTACHAIN_LEDGER_ABI);
    const tuple = [
      record.proposalId,
      record.voter,
      record.choiceCommitment,
      record.nonce,
      record.choice,
      record.salt,
      record.revealed,
      record.submittedAt,
      record.revealedAt,
    ];
    const encoded = iface.encodeFunctionResult('getVotes', [[tuple]]);
    const [decoded] = iface.decodeFunctionResult('getVotes', encoded) as unknown as [unknown[]];
    expect(decoded).toHaveLength(1);
  });
});
