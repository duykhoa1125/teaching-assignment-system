import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import {
    resolveDefaultRound,
    resolveSemesterForRound,
    roundFromUrl,
} from './round-navigation';
import type { AssignmentRound } from '../catalogs/types.ts';

export { resolveDefaultRound, resolveSemesterForRound };

export function useRoundSelection(
    rounds: readonly AssignmentRound[],
    contextId: string,
    activeContextRound?: string,
    activeRoundId?: number,
) {
    const [params, setParams] = useSearchParams();
    const urlContext = params.get('context_id');
    const changingContext = urlContext !== null && urlContext !== contextId;
    const fallback = resolveDefaultRound(
        rounds,
        contextId,
        activeContextRound,
        activeRoundId,
    );
    const activeRound = changingContext
        ? fallback
        : roundFromUrl(rounds, params.get('round_id'), fallback);
    useEffect(() => {
        if (!changingContext) return;
        const next = new URLSearchParams(params);
        for (const key of ['round_id', 'version_id', 'run_id'])
            next.delete(key);
        next.set('context_id', contextId);
        setParams(next, { replace: true });
    }, [changingContext, contextId, params, setParams]);
    const selectRoundId = (roundId: number) => {
        if (!rounds.some((round) => round.id === roundId)) return;
        const next = new URLSearchParams(params);
        next.set('round_id', String(roundId));
        next.set('context_id', contextId);
        next.delete('version_id');
        next.delete('run_id');
        setParams(next);
    };

    return { activeRound, selectRoundId };
}
