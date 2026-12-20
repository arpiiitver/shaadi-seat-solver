import { stepExplain, type FlowState } from '../../../src/solver/pipeline';

/** Step Functions task: explain. Scores the plan and writes the reasons for each seat. */
export const handler = async (state: FlowState): Promise<FlowState> => {
  const t = Date.now();
  // Drop the intermediate solution / base plan so the state stays well under the 256 KB limit.
  const { solution: _s, basePlan: _b, ...next } = stepExplain(state, 'lambda');
  console.log(JSON.stringify({ step: 'explain', eventId: state.eventId, mode: state.mode, ms: Date.now() - t, metrics: next.plan?.metrics }));
  return next;
};
