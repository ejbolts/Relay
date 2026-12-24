import { expect, it } from 'vitest';
import { requestFailureText } from './requestErrors';

it('blames our side only for the server’s own faults, and always keeps the code', () => {
  expect(requestFailureText(500)).toBe('Something went wrong on our side (500). Try again.');
  expect(requestFailureText(502)).toBe('Something went wrong on our side (502). Try again.');
  // A proxy in between can refuse a request that never reached Relay.
  expect(requestFailureText(413)).toBe('Something went wrong (413). Try again.');
  expect(requestFailureText(404)).toBe('Something went wrong (404). Try again.');
});
