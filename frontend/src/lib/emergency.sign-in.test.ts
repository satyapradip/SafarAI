import { describe, it, expect } from 'vitest';
import { SOS_RATE_LIMITED, SOS_RECORD_FAILED, SOS_SIGN_IN_REQUIRED, describeSosRecordFailure } from './emergency';

// R1-F: recording an SOS needs an account (R1-C). A guest is told so and offered sign-in, instead of a
// generic recording failure. No message implies that an alert was sent or that anyone was contacted.

describe('describeSosRecordFailure', () => {
  it.each([
    ['UNAUTHORIZED', 401],
    ['SESSION_EXPIRED', 401],
  ])('a %s (%i) failure offers sign-in', (code, statusCode) => {
    expect(describeSosRecordFailure({ code, statusCode, message: 'x' })).toEqual({ message: SOS_SIGN_IN_REQUIRED, needsSignIn: true });
  });

  it('a rate-limited (429) failure explains the limit without a sign-in prompt', () => {
    expect(describeSosRecordFailure({ code: 'RATE_LIMITED', statusCode: 429 })).toEqual({ message: SOS_RATE_LIMITED, needsSignIn: false });
  });

  it.each([[{ statusCode: 500 }], [{ statusCode: 0 }], [new Error('boom')], [null], ['text']])(
    'any other failure (%j) is the generic recording failure',
    (err) => {
      expect(describeSosRecordFailure(err)).toEqual({ message: SOS_RECORD_FAILED, needsSignIn: false });
    }
  );

  it('every failure message says nothing was recorded or sent, and points to a helpline', () => {
    for (const message of [SOS_SIGN_IN_REQUIRED, SOS_RATE_LIMITED, SOS_RECORD_FAILED]) {
      expect(message).toMatch(/not recorded|Nothing has been recorded|could not be recorded/);
      expect(message).toMatch(/[Nn]obody has been notified/);
      expect(message).toMatch(/112|helpline/);
      expect(message).not.toMatch(/dispatched|on the way|help is coming|alert sent|notified (police|emergency)/i);
    }
  });
});
