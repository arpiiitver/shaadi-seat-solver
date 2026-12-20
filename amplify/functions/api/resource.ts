import { defineFunction } from '@aws-amplify/backend';

export const apiFn = defineFunction({
  name: 'seating-api',
  entry: './handler.ts',
  runtime: 22,
  memoryMB: 512,
  timeoutSeconds: 29,
});
