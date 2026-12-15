'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, ArrowUpDown, Flag, MapPin } from 'lucide-react';
import { MAX_PLACE_QUERY_LENGTH, wizardPrefillHref } from '@/lib/place-selection';

/** Place names remain editable search terms. Scene changes never select a route or reset a draft. */
export function JourneyStarter() {
  const router = useRouter();
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    router.push(wizardPrefillHref(origin, destination));
  };

  return (
    <form onSubmit={handleSubmit} aria-labelledby="trip-starter-title" data-avoid-floating="" className="drive-form">
      <h2 id="trip-starter-title">Plan your drive</h2>
      <div className="drive-fields">
        <label htmlFor="trip-starter-from">
          <MapPin size={21} aria-hidden="true" />
          <span>From</span>
          <input id="trip-starter-from" value={origin} maxLength={MAX_PLACE_QUERY_LENGTH}
            onChange={e => setOrigin(e.target.value)} placeholder="Starting point" autoComplete="off" />
        </label>
        <button type="button" className="drive-swap" aria-label="Swap starting point and destination"
          onClick={() => { setOrigin(destination); setDestination(origin); }}>
          <ArrowUpDown size={19} aria-hidden="true" />
        </button>
        <label htmlFor="trip-starter-to">
          <Flag size={21} aria-hidden="true" />
          <span>To</span>
          <input id="trip-starter-to" value={destination} maxLength={MAX_PLACE_QUERY_LENGTH}
            onChange={e => setDestination(e.target.value)} placeholder="Destination" autoComplete="off" />
        </label>
      </div>
      <button type="submit" className="drive-submit">
        Plan this trip <ArrowUpRight size={21} aria-hidden="true" />
      </button>
    </form>
  );
}
