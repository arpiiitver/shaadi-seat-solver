import { stepValidate, type FlowState } from '../../../src/solver/pipeline';

/** Step Functions task: validate. Receives the workflow state, returns the next state. */
export const handler = async (state: FlowState): Promise<FlowState> => {
  const t = Date.now();
  const next = stepValidate(state, 'lambda');
  console.log(JSON.stringify({ step: 'validate', eventId: state.eventId, mode: state.mode, ms: Date.now() - t, trace: next.trace.at(-1) }));
  return next;
};
