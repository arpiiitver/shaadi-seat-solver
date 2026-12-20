import { defineFunction } from '@aws-amplify/backend';

export const repairFn = defineFunction({
  name: 'seating-repair',
  entry: './handler.ts',
  runtime: 22,
  memoryMB: 1769,
  timeoutSeconds: 60,
});
