import { defineFunction } from '@aws-amplify/backend';

export const explainFn = defineFunction({
  name: 'seating-explain',
  entry: './handler.ts',
  runtime: 22,
  memoryMB: 1024,
  timeoutSeconds: 30,
});
