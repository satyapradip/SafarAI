import { describe, it, expect, vi } from 'vitest';
import { shareOrCopyLink, shareOutcomeMessage } from './share-link';

const DATA = { title: 'Mumbai → Goa', url: 'https://safarai.test/trips/intent_x' };

function abortError() {
  const err = new Error('Share canceled');
  err.name = 'AbortError';
  return err;
}

describe('shareOrCopyLink', () => {
  it('uses the share sheet when available', async () => {
    const share = vi.fn(async () => {});
    const writeText = vi.fn(async () => {});
    expect(await shareOrCopyLink(DATA, { share, clipboard: { writeText } })).toBe('shared');
    expect(share).toHaveBeenCalledWith({ title: DATA.title, url: DATA.url });
    expect(writeText).not.toHaveBeenCalled();
  });

  it('copies the link when the browser has no share sheet (e.g. desktop Firefox)', async () => {
    const writeText = vi.fn(async () => {});
    expect(await shareOrCopyLink(DATA, { clipboard: { writeText } })).toBe('copied');
    expect(writeText).toHaveBeenCalledWith(DATA.url);
  });

  it('a dismissed share sheet is a cancellation, without copying', async () => {
    const writeText = vi.fn(async () => {});
    const share = vi.fn(async () => {
      throw abortError();
    });
    expect(await shareOrCopyLink(DATA, { share, clipboard: { writeText } })).toBe('cancelled');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('falls back to copying when sharing fails for another reason', async () => {
    const share = vi.fn(async () => {
      throw new Error('NotAllowedError');
    });
    const writeText = vi.fn(async () => {});
    expect(await shareOrCopyLink(DATA, { share, clipboard: { writeText } })).toBe('copied');
  });

  it('reports failure when copying is refused or impossible', async () => {
    const writeText = vi.fn(async () => {
      throw new Error('denied');
    });
    expect(await shareOrCopyLink(DATA, { clipboard: { writeText } })).toBe('failed');
    expect(await shareOrCopyLink(DATA, {})).toBe('failed');
    expect(await shareOrCopyLink(DATA, undefined)).toBe('failed');
  });
});

describe('shareOutcomeMessage', () => {
  it('confirms a copy, explains a failure, and stays silent otherwise', () => {
    expect(shareOutcomeMessage('copied')).toBe('Link copied to clipboard.');
    expect(shareOutcomeMessage('failed')).toMatch(/address bar/);
    expect(shareOutcomeMessage('shared')).toBeNull();
    expect(shareOutcomeMessage('cancelled')).toBeNull();
  });
});
