import { skipToken, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { ChargingSessionDto } from '@safarai/types';
import { getSessionEpoch } from '@/lib/api-client';
import { cancelChargingHold, holdCancellationError, listChargingHolds, type HoldCancellationResult } from '@/lib/charging-holds';

type Outcome = { holdId: string; success: boolean; title: string; text: string };
export type HoldCancellationPhase = 'sending' | HoldCancellationResult['kind'];
type Operation = { id: symbol; phase: HoldCancellationPhase };
interface CancellationState {
  holds: ReadonlyMap<string, Operation>;
  feedbackOperationId: symbol | null;
  feedback: Outcome | null;
}
const emptyState: CancellationState = { holds: new Map(), feedbackOperationId: null, feedback: null };

export function createChargingHoldOperations(client: QueryClient, userId: string, sessionEpoch: number) {
  const historyKey = ['charging-holds', userId, sessionEpoch] as const;
  const operationsKey = ['charging-hold-operations', userId, sessionEpoch] as const;

  function clearFeedback() {
    client.setQueryData<CancellationState>(operationsKey, (state) => (
      state && { ...state, feedbackOperationId: null, feedback: null }
    ));
  }

  async function loadHistory(signal: AbortSignal): Promise<ChargingSessionDto[]> {
    const previous = client.getQueryData<CancellationState>(operationsKey);
    const history = await listChargingHolds(userId, signal);
    signal.throwIfAborted();
    if (previous?.holds.size && sessionEpoch === getSessionEpoch()) {
      const statusById = new Map(history.map((hold) => [hold.id, hold.status]));
      client.setQueryData<CancellationState>(operationsKey, (current) => {
        if (!current) return current;

        const holds = new Map(current.holds);
        let feedback = current.feedback;
        for (const [id, operation] of previous.holds) {
          if (holds.get(id) !== operation) continue;
          const status = statusById.get(id);
          // BOOKED is a committed snapshot. It cannot settle a write whose result is still unknown.
          if (operation.phase === 'rejected' || status === 'CANCELLED' || status === 'ACTIVE' || status === 'COMPLETED') {
            holds.delete(id);
            if (operation.phase === 'unknown' && current.feedbackOperationId === operation.id) feedback = null;
          }
        }
        return holds.size === current.holds.size ? current : { ...current, holds, feedback };
      });
    }
    return history;
  }

  async function cancelHold(holdId: string) {
    if (sessionEpoch !== getSessionEpoch() || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
    const existing = client.getQueryData<CancellationState>(operationsKey) ?? emptyState;
    if (existing.holds.has(holdId)) return;

    let operation: Operation = { id: Symbol(), phase: 'sending' };
    const holds = new Map(existing.holds).set(holdId, operation);
    client.setQueryData(operationsKey, { holds, feedbackOperationId: operation.id, feedback: null });

    function settle(result: HoldCancellationResult) {
      if (sessionEpoch !== getSessionEpoch() || operation.phase === result.kind) return;
      const current = client.getQueryData<CancellationState>(operationsKey);
      if (!current) return;
      const guarded = current.holds.get(holdId);
      const ownsFeedback = current.feedbackOperationId === operation.id;
      if (guarded !== operation) {
        // History can settle eligibility while the original DELETE is still awaiting an acknowledgement.
        if (!guarded && ownsFeedback && result.kind === 'confirmed') {
          client.setQueryData(operationsKey, { ...current, feedback: cancellationFeedback(holdId, result) });
        }
        return;
      }

      operation = { ...operation, phase: result.kind };
      // A read already in progress might have captured the state from before this outcome.
      void client.cancelQueries({ queryKey: historyKey, exact: true });
      client.setQueryData<CancellationState>(operationsKey, {
        ...current,
        holds: new Map(current.holds).set(holdId, operation),
        feedback: ownsFeedback ? cancellationFeedback(holdId, result) : current.feedback,
      });
      void client.invalidateQueries({ queryKey: historyKey, exact: true });
    }

    const result = await cancelChargingHold(holdId, () => settle({ kind: 'unknown' }));
    settle(result);
  }

  return { historyKey, operationsKey, clearFeedback, loadHistory, cancelHold };
}

function cancellationFeedback(holdId: string, result: HoldCancellationResult): Outcome {
  if (result.kind === 'confirmed') {
    return {
      holdId, success: true, title: 'Hold cancelled',
      text: 'SafarAI cancelled this hold. No charging operator was contacted.',
    };
  }
  if (result.kind === 'rejected') {
    return { holdId, success: false, title: 'Cancellation declined', text: holdCancellationError(result.error) };
  }
  return {
    holdId, success: false, title: 'Cancellation could not be confirmed',
    text: 'SafarAI has not received confirmation. Check the latest status in your history.',
  };
}

export function useChargingHoldOperations(userId: string, sessionEpoch: number) {
  const actions = createChargingHoldOperations(useQueryClient(), userId, sessionEpoch);
  // AuthProvider clears this in-memory cache on sign-out or sign-in.
  const { data: operations = emptyState } = useQuery<CancellationState>({
    queryKey: actions.operationsKey,
    queryFn: skipToken,
    gcTime: Infinity,
  });
  return { ...actions, operations };
}
