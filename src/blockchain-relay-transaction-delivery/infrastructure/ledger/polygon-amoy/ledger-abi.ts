/**
 * Ledger ABI. Tuple-returning functions use full JSON fragments (ethers v6
 * requires `components` for tuples; human-readable `returns (tuple[])`
 * strings are rejected with "Invalid Fragment" and cannot be decoded).
 * Field order mirrors `VoteRecord` in `contracts/contracts/VotoChainLedger.sol`.
 */
const VOTE_RECORD_COMPONENTS = [
  { name: 'proposalId', type: 'bytes32' },
  { name: 'voter', type: 'address' },
  { name: 'choiceCommitment', type: 'bytes32' },
  { name: 'nonce', type: 'bytes32' },
  { name: 'choice', type: 'uint8' },
  { name: 'salt', type: 'bytes32' },
  { name: 'revealed', type: 'bool' },
  { name: 'submittedAt', type: 'uint64' },
  { name: 'revealedAt', type: 'uint64' },
] as const;

export const VOTACHAIN_LEDGER_ABI = [
  'function submitVote(bytes32 proposalId, bytes32 choiceCommitment, bytes32 nonce, uint8 v, bytes32 r, bytes32 s)',
  'function voteCount(bytes32 proposalId) view returns (uint256)',
  {
    type: 'function',
    name: 'getVotes',
    stateMutability: 'view',
    inputs: [
      { name: 'proposalId', type: 'bytes32' },
      { name: 'offset', type: 'uint256' },
      { name: 'limit', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'tuple[]', components: [...VOTE_RECORD_COMPONENTS] }],
  },
  {
    type: 'function',
    name: 'getVote',
    stateMutability: 'view',
    inputs: [
      { name: 'proposalId', type: 'bytes32' },
      { name: 'voter', type: 'address' },
    ],
    outputs: [{ name: '', type: 'tuple', components: [...VOTE_RECORD_COMPONENTS] }],
  },
  'function hasVoted(bytes32 proposalId, address voter) view returns (bool)',
  'function proposals(bytes32 proposalId) view returns (uint8, bool, bool, uint64, uint64, uint256, bytes32)',
  'event VoteSubmitted(bytes32 indexed proposalId, address indexed voter, bytes32 indexed choiceCommitment, bytes32 nonce, uint64 submittedAt)',
] as const;
