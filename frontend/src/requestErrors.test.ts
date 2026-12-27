import { expect, it } from 'vitest';
import { requestFailureText } from './requestErrors';

it('blames our side only for the server’s own faults, and always keeps the code', () => {
  expect(requestFailureText(500)).toBe('Something went wrong on our side (500). Try\u00a0again.');
  expect(requestFailureText(502)).toBe('Something went wrong on our side (502). Try\u00a0again.');
  expect(requestFailureText(400)).toBe('Something went wrong (400).');
});

it('says what is wrong, and suggests trying again only where that can help', () => {
  // A proxy in between can refuse a request that never reached Relay.
  expect(requestFailureText(413)).toBe('This is too large to send (413).');
  expect(requestFailureText(403)).toBe('You do not have access to this (403).');
  expect(requestFailureText(404)).toBe('This could not be found (404).');
  expect(requestFailureText(408)).toBe('Something went wrong (408). Try\u00a0again.');
  expect(requestFailureText(429)).toBe('Something went wrong (429). Try\u00a0again.');
});
