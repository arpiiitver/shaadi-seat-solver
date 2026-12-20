import { defineFunction } from '@aws-amplify/backend';

export const validateFn = defineFunction({
  name: 'seating-validate',
  entry: './handler.ts',
  runtime: 22,
  memoryMB: 512,
  timeoutSeconds: 15,
});
