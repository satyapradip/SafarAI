/**
 * Sharing a page link: the Web Share sheet where the browser has one, otherwise the clipboard. A dismissed
 * share sheet is a cancellation, not an error; a failed share falls back to copying.
 */
export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

export interface ShareCapableNavigator {
  share?: (data: { title?: string; url?: string }) => Promise<void>;
  clipboard?: { writeText?: (text: string) => Promise<void> };
}

export async function shareOrCopyLink(
  data: { title: string; url: string },
  nav: ShareCapableNavigator | undefined
): Promise<ShareOutcome> {
  if (typeof nav?.share === 'function') {
    try {
      await nav.share({ title: data.title, url: data.url });
      return 'shared';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return 'cancelled';
      // Share failed for another reason (e.g. not allowed): try the clipboard instead.
    }
  }
  if (typeof nav?.clipboard?.writeText === 'function') {
    try {
      await nav.clipboard.writeText(data.url);
      return 'copied';
    } catch {
      return 'failed';
    }
  }
  return 'failed';
}

/** What to tell the traveler after sharing; null when nothing needs saying (shared, or they cancelled). */
export function shareOutcomeMessage(outcome: ShareOutcome): string | null {
  if (outcome === 'copied') return 'Link copied to clipboard.';
  if (outcome === 'failed') return 'Could not share or copy the link. Copy it from the address bar.';
  return null;
}
