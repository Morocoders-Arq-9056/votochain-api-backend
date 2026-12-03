import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { IUnitOfWork } from '../../../src/shared/domain/repositories/unit-of-work.js';
import { VoteCommandServiceImpl } from '../../../src/voting/application/internal/commandservices/vote-command.service.impl.js';
import { ExternalNotificationsService } from '../../../src/voting/application/internal/outboundservices/acl/external-notifications.service.js';
import { ExternalWalletService } from '../../../src/voting/application/internal/outboundservices/acl/external-wallet.service.js';
import { ReplayRejectedError } from '../../../src/voting/domain/exceptions/replay-rejected.error.js';
import { Proposal } from '../../../src/voting/domain/model/aggregates/proposal.aggregate.js';
import { VoteAuthorization } from '../../../src/voting/domain/model/aggregates/vote-authorization.aggregate.js';
import { CastVoteIdempotentlyCommand } from '../../../src/voting/domain/model/commands/cast-vote-idempotently.command.js';
import { VoteCastEvent } from '../../../src/voting/domain/model/events/vote-cast.event.js';
import { AuthorizationId } from '../../../src/voting/domain/model/valueobjects/authorization-id.value-object.js';
import { AuthorizationStatus } from '../../../src/voting/domain/model/valueobjects/authorization-status.value-object.js';
import { BallotOptions } from '../../../src/voting/domain/model/valueobjects/ballot-options.value-object.js';
import { Choice } from '../../../src/voting/domain/model/valueobjects/choice.value-object.js';
import { CommunityId } from '../../../src/voting/domain/model/valueobjects/community-id.value-object.js';
import { EligibilitySnapshot } from '../../../src/voting/domain/model/valueobjects/eligibility-snapshot.value-object.js';
import { PersonId } from '../../../src/voting/domain/model/valueobjects/person-id.value-object.js';
import { ProposalId } from '../../../src/voting/domain/model/valueobjects/proposal-id.value-object.js';
import { QuorumSnapshot } from '../../../src/voting/domain/model/valueobjects/quorum-snapshot.value-object.js';
import { VoterAddress } from '../../../src/voting/domain/model/valueobjects/voter-address.value-object.js';
import type { VoteRepository } from '../../../src/voting/domain/repositories/vote.repository.js';

const voter = VoterAddress.of('0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');

function setup() {
  const personId = PersonId.of('per-1');
  const communityId = CommunityId.of('comm-1');
  const proposal = Proposal.create(
    ProposalId.of('prop-1'),
    communityId,
    BallotOptions.of(['yes', 'no']),
  );
  proposal.open(QuorumSnapshot.freeze({ threshold: 1, basis: 'members' }));
  const auth = VoteAuthorization.request(
    AuthorizationId.generate(),
    proposal.id,
    voter,
    personId,
    60,
  );
  auth.grant(
    EligibilitySnapshot.freeze({
      personId,
      communityId,
      verdict: 'ELIGIBLE',
      reference: 'roster-1',
    }),
  );
  auth.pullDomainEvents();

  const keys = new Map<string, string>();
  const saveVoteId = vi.fn(async (key: string, id: string) => {
    keys.set(key, id);
  });
  const saveVote = vi.fn<VoteRepository['save']>().mockResolvedValue(undefined);
  const sign = vi.fn().mockResolvedValue('27:0xabc:0xdef');
  const requestDelivery = vi.fn().mockResolvedValue('dsp-1');
  const voteCast = vi.fn();
  const events = new EventEmitter2();
  events.on(VoteCastEvent.eventName, voteCast);
  const uow: IUnitOfWork = {
    run: (fn) => fn(),
    async runWithAfterCommit(fn, afterCommit) {
      const result = await fn();
      await afterCommit(result);
      return result;
    },
  };
  const service = new VoteCommandServiceImpl(
    {
      findById: async () => proposal,
      findByCommunityAndStatus: vi.fn(),
      save: vi.fn(),
    },
    {
      findById: async () => auth,
      findPendingByProposalAndVoter: vi.fn(),
      findExpiredPending: vi.fn(),
      save: vi.fn(),
    },
    {
      findById: vi.fn(),
      findByProposalAndVoter: vi.fn(),
      findConfirmedByProposal: vi.fn(),
      save: saveVote,
    },
    uow,
    events,
    new ExternalWalletService({
      sign,
      addressFor: vi.fn(),
      answerCapability: vi.fn(),
      retireWalletByPerson: vi.fn(),
    }),
    { recoverSigner: async () => voter.value },
    new ExternalNotificationsService(
      {
        requestDelivery,
        getStandingByKey: vi.fn(),
        getHistory: vi.fn(),
        scrubDispatchesByPerson: vi.fn(),
      },
      new ConfigService(),
    ),
    { findVoteIdByKey: async (key) => keys.get(key) ?? null, saveVoteId },
  );
  const cast = (key: string) =>
    service.castVoteIdempotently(
      new CastVoteIdempotentlyCommand(auth.id, Choice.of('yes'), key),
    );
  return { auth, cast, requestDelivery, saveVote, saveVoteId, sign, voteCast };
}

describe('Idempotent vote casting', () => {
  it('returns the original vote on retry without signing, saving or notifying again', async () => {
    const {
      auth,
      cast,
      requestDelivery,
      saveVote,
      saveVoteId,
      sign,
      voteCast,
    } = setup();

    const original = await cast('vote-request-1');
    expect(original.replayed).toBe(false);
    expect(await cast('vote-request-1')).toEqual({
      voteId: original.voteId,
      replayed: true,
    });
    expect(auth.status).toBe(AuthorizationStatus.CONSUMED);
    expect(saveVoteId).toHaveBeenCalledExactlyOnceWith(
      'vote-request-1',
      original.voteId.value,
    );
    expect(saveVote.mock.calls[0]?.[0].id).toEqual(original.voteId);
    expect(saveVote).toHaveBeenCalledOnce();
    expect(sign).toHaveBeenCalledOnce();
    expect(voteCast).toHaveBeenCalledOnce();
    expect(requestDelivery).toHaveBeenCalledOnce();
  });

  it('rejects a new key after the authorization has been used without signing again', async () => {
    const { cast, saveVote, saveVoteId, sign } = setup();
    await cast('vote-request-1');

    await expect(cast('vote-request-2')).rejects.toThrow(ReplayRejectedError);
    expect(sign).toHaveBeenCalledOnce();
    expect(saveVote).toHaveBeenCalledOnce();
    expect(saveVoteId).toHaveBeenCalledOnce();
  });
});
