'use client';

import Image from 'next/image';
import localFont from 'next/font/local';
import { useRef } from 'react';
import { ArrowLeft, ArrowRight, Pause, Play } from 'lucide-react';
import mountains from '@/assets/drives/himalayas.webp';
import desert from '@/assets/drives/rajasthan.webp';
import coast from '@/assets/drives/coast.webp';
import { JourneyStarter } from './JourneyStarter';
import { INTERVAL_MS, useDriveShow } from './useDriveShow';
import './drives.css';

const poster = localFont({ src: '../../assets/fonts/anton-latin-400-normal.woff2', display: 'swap' });

const drives = [
  { id: 'mountains', name: 'Himalayas', image: mountains, alt: 'Illustration of an electric SUV by a Himalayan lake',
    title: <>The open road <em>awaits.</em></> },
  { id: 'desert', name: 'Rajasthan', image: desert, alt: 'Illustration of a deep-blue electric car crossing the dunes of Rajasthan',
    title: <>Chase the sun</> },
  { id: 'sea', name: 'Goa', image: coast, alt: 'Illustration of a red electric car on the Goa coast',
    title: <>Follow the <em>coast.</em></> },
];

export function LandingHero() {
  const { container, index, setIndex, playing, paused, setPaused, reduced, setEditing } = useDriveShow(drives.length);
  const drive = drives[index];
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const move = (step: number) => setIndex(current => (current + step + drives.length) % drives.length);

  return (
    <section ref={container} aria-label="Scenic EV drives" aria-roledescription="carousel"
      className="drive" data-scene={drive.id} data-playing={playing}
      onTouchStart={event => {
        const point = event.touches[0];
        swipe.current = event.touches.length === 1 && !(event.target as Element).closest('button, form')
          ? { x: point.clientX, y: point.clientY } : null;
      }}
      onTouchCancel={() => { swipe.current = null; }}
      onTouchEnd={event => {
        if (!swipe.current) return;
        const point = event.changedTouches[0];
        const dx = point.clientX - swipe.current.x;
        if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(point.clientY - swipe.current.y) * 2) move(dx < 0 ? 1 : -1);
        swipe.current = null;
      }}
    >
      {drives.map((item, i) => (
        <div key={item.id} className={'drive-photo ' + item.id} aria-hidden={i !== index}>
          <Image src={item.image} fill sizes="(max-width: 700px) 150vw, 100vw"
            fetchPriority={i === index ? 'high' : 'low'} loading="eager" placeholder="blur" alt={item.alt} />
        </div>
      ))}
      <div key={drive.id} className="drive-copy">
        {drive.id === 'desert' && <p>Electric road trips</p>}
        <h1 id="hero-title" className={drive.id === 'desert' ? poster.className : undefined}>{drive.title}</h1>
        {drive.id !== 'desert' && <p>Plan your EV route, estimate arrival charge and find chargers along the way.</p>}
      </div>

      <div className="drive-controls" role="group" aria-label="Scene controls">
        {!reduced && (
          <button type="button" aria-label={paused ? 'Play journey' : 'Pause journey'} onClick={() => setPaused(!paused)}>
            {paused ? <Play size={17} fill="currentColor" /> : <Pause size={17} fill="currentColor" />}
          </button>
        )}
        <span className="drive-place" aria-live={playing ? 'off' : 'polite'}>{drive.name}</span>
        {!reduced && <span className="drive-track" aria-hidden="true">
          {playing && <span key={index} style={{ animationDuration: INTERVAL_MS + 'ms' }} />}
        </span>}
        <span className="drive-count">0{index + 1} / 0{drives.length}</span>
        <button type="button" aria-label="Previous scene" onClick={() => move(-1)}><ArrowLeft size={20} /></button>
        <button type="button" aria-label="Next scene" onClick={() => move(1)}><ArrowRight size={20} /></button>
      </div>

      <div className="drive-picker" role="group" aria-label="Choose scenery">
        {drives.map((item, i) => (
          <button key={item.id} type="button" onClick={() => setIndex(i)}
            aria-label={'Show ' + item.name} aria-pressed={index === i}>
            <Image src={item.image} alt="" fill sizes="96px" />
          </button>
        ))}
      </div>

      <div className="drive-planner" onFocus={() => setEditing(true)}
        onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setEditing(false); }}>
        <JourneyStarter />
      </div>
    </section>
  );
}
