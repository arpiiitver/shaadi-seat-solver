import { defineFunction } from '@aws-amplify/backend';

export const solveFn = defineFunction({
  name: 'seating-solve',
  entry: './handler.ts',
  runtime: 22,
  memoryMB: 1769,
  timeoutSeconds: 60,
});
