/**
 * App shell — Definitive Visual Repair.
 * Logic/lib/state/tests: untouched.
 */

import { useEffect, useState } from 'react';
import { AppProvider, useApp } from './state/AppContext';
import { GhostGuide } from './components/GhostGuide';
import { GravestoneList } from './components/GravestoneList';
import { SampleDataButton } from './components/SampleDataButton';
import { SparkleTrail } from './components/SparkleTrail';
import { SoulsSavedCounter } from './components/SoulsSavedCounter';
import { SubscriptionTicker } from './components/SubscriptionTicker';
import { SummoningIntro } from './components/SummoningIntro';
import { UploadPanel } from './components/UploadPanel';
import { ResultsDashboard } from './components/ResultsDashboard';

/* ────────────────────────────────────────────────────────────────
   SPECTER: Definitive SVG ghost illustration.
   Wider canvas (500×480), tall flowing shroud, detailed anatomy:
   – Full-height spectral entity with asymmetric, irregular edges
   – Deep orbital eye sockets with multi-layer bloom eyes
   – Crimson rim lighting along left shoulder
   – Five layers of base mist/atmosphere
   – No visible mouth
   ──────────────────────────────────────────────────────────────── */
function SpecterIllustration() {
  return (
    <svg
      className="hero-specter"
      viewBox="0 0 500 480"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        {/* ── Gradients ── */}
        <radialGradient id="sp-body" cx="50%" cy="20%" r="62%">
          <stop offset="0%"   stopColor="#1c0303" />
          <stop offset="45%"  stopColor="#0d0101" />
          <stop offset="85%"  stopColor="#060000" />
          <stop offset="100%" stopColor="#030000" />
        </radialGradient>

        <radialGradient id="sp-bodyHL" cx="30%" cy="10%" r="50%">
          <stop offset="0%"   stopColor="#2d0505" stopOpacity="0.8" />
          <stop offset="100%" stopColor="transparent" stopOpacity="0" />
        </radialGradient>

        <radialGradient id="sp-rimLight" cx="0%" cy="40%" r="100%">
          <stop offset="0%"   stopColor="#8b0000" stopOpacity="0.4" />
          <stop offset="100%" stopColor="transparent" stopOpacity="0" />
        </radialGradient>

        <radialGradient id="sp-eyeL" cx="40%" cy="38%" r="55%">
          <stop offset="0%"   stopColor="#ff2020" stopOpacity="1" />
          <stop offset="30%"  stopColor="#dd0000" stopOpacity="0.95" />
          <stop offset="65%"  stopColor="#8b0000" stopOpacity="0.75" />
          <stop offset="100%" stopColor="#500000" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sp-eyeR" cx="40%" cy="38%" r="55%">
          <stop offset="0%"   stopColor="#ff1818" stopOpacity="1" />
          <stop offset="30%"  stopColor="#dd0000" stopOpacity="0.95" />
          <stop offset="65%"  stopColor="#8b0000" stopOpacity="0.75" />
          <stop offset="100%" stopColor="#500000" stopOpacity="0" />
        </radialGradient>

        <radialGradient id="sp-socketL" cx="50%" cy="50%" r="50%">
          <stop offset="0%"   stopColor="#030000" stopOpacity="1" />
          <stop offset="55%"  stopColor="#0a0000" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#150303" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sp-socketR" cx="50%" cy="50%" r="50%">
          <stop offset="0%"   stopColor="#030000" stopOpacity="1" />
          <stop offset="55%"  stopColor="#0a0000" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#150303" stopOpacity="0" />
        </radialGradient>

        <radialGradient id="sp-ground" cx="50%" cy="5%" r="80%">
          <stop offset="0%"   stopColor="#180202" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>

        <radialGradient id="sp-mist" cx="50%" cy="50%" r="50%">
          <stop offset="0%"   stopColor="#180101" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>

        {/* ── Filters ── */}
        {/* Soft edge blur for body */}
        <filter id="sp-feather" x="-12%" y="-8%" width="124%" height="118%">
          <feGaussianBlur stdDeviation="2.4" result="b" />
          <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>

        {/* Atmospheric mist blur */}
        <filter id="sp-fog" x="-25%" y="-25%" width="150%" height="150%">
          <feGaussianBlur stdDeviation="8" />
        </filter>

        {/* Eye glow bloom — multiple merge for intensity */}
        <filter id="sp-eyeBloom" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="2.5" result="g1" />
          <feGaussianBlur stdDeviation="6" result="g2" in="SourceGraphic" />
          <feMerge>
            <feMergeNode in="g2"/>
            <feMergeNode in="g1"/>
            <feMergeNode in="g1"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>

        {/* Rim light blur */}
        <filter id="sp-rim" x="-20%" y="-10%" width="140%" height="120%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>

      {/* ── Layer 1: Deepest atmospheric mist ── */}
      <ellipse cx="250" cy="440" rx="230" ry="40"
        fill="url(#sp-ground)" />
      <ellipse cx="250" cy="450" rx="210" ry="28"
        fill="url(#sp-mist)" filter="url(#sp-fog)" />
      <ellipse cx="250" cy="460" rx="260" ry="22"
        fill="#0c0000" opacity="0.4" filter="url(#sp-fog)" />

      {/* ── Layer 2: Distant graveyard silhouettes ── */}
      <g opacity="0.28">
        {/* Left tombstone cluster */}
        <path d="M28 320 C28 308 36 298 36 298 C36 298 44 308 44 320 L44 355 L28 355 Z"
          fill="#120101" />
        <line x1="36" y1="306" x2="36" y2="332"
          stroke="#1a0303" strokeWidth="1.2" />
        <line x1="29" y1="316" x2="43" y2="316"
          stroke="#1a0303" strokeWidth="0.8" />
        {/* Smaller left */}
        <path d="M14 334 C14 326 20 318 20 318 C20 318 26 326 26 334 L26 358 L14 358 Z"
          fill="#0d0101" opacity="0.7" />
      </g>
      <g opacity="0.22">
        {/* Right tombstone cluster */}
        <path d="M452 328 C452 316 460 306 460 306 C460 306 468 316 468 328 L468 360 L452 360 Z"
          fill="#120101" />
        <line x1="460" y1="314" x2="460" y2="340"
          stroke="#1a0303" strokeWidth="1.2" />
        <path d="M468 336 C468 328 474 322 474 322 C474 322 480 328 480 336 L480 360 L468 360 Z"
          fill="#0d0101" opacity="0.7" />
      </g>

      {/* ── Layer 3: Ghost body — smooth organic shroud ── */}
      {/*
        The shroud is a tall bell-like form with:
        - Wider shoulders (spread to ~125 and 375)
        - Irregular, slightly asymmetric lower hem with 7 lobes
        - Natural taper at the neck/crown
      */}
      <path
        d="
          M250 16
          C218 16 186 28 165 52
          C144 76 136 108 130 148
          C124 188 120 228 115 268
          C110 308 106 338 102 368

          C112 362 122 354 134 362
          C142 368 150 356 162 362
          C172 368 180 354 192 358
          C200 362 206 372 212 374
          C218 376 226 370 232 362
          C238 354 244 374 250 376
          C256 374 262 354 268 362
          C274 370 280 376 286 374
          C292 372 298 362 310 358
          C322 354 330 368 342 362
          C354 356 362 368 370 362
          C382 354 392 362 398 368

          C394 338 390 308 385 268
          C380 228 376 188 370 148
          C364 108 356 76 335 52
          C314 28 282 16 250 16 Z
        "
        fill="url(#sp-body)"
        filter="url(#sp-feather)"
        opacity="0.98"
      />

      {/* Inner volume: dark upper crown shadow */}
      <path
        d="M250 16
           C228 16 206 26 192 46
           C178 66 172 92 170 124
           C184 108 206 100 230 100
           C238 100 246 102 250 104
           C254 102 262 100 270 100
           C294 100 316 108 330 124
           C328 92 322 66 308 46
           C294 26 272 16 250 16 Z"
        fill="#040000"
        opacity="0.5"
      />

      {/* Crimson rim lighting on left edge */}
      <path
        d="M165 52
           C140 80 130 120 125 165
           C120 210 118 250 115 290"
        stroke="#8b0000"
        strokeWidth="6"
        fill="none"
        strokeLinecap="round"
        opacity="0.35"
        filter="url(#sp-rim)"
      />
      <path
        d="M165 52
           C142 78 132 118 128 162
           C123 206 120 248 117 286"
        stroke="#cc0000"
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
        opacity="0.2"
      />

      {/* Shroud fold lines — fabric texture */}
      <g opacity="0.18" stroke="#2a0505" strokeWidth="1" fill="none" strokeLinecap="round">
        <path d="M200 48 Q204 88 198 148" />
        <path d="M222 30 Q226 72 222 134" />
        <path d="M250 24 Q252 68 250 132" />
        <path d="M278 30 Q274 72 278 134" />
        <path d="M300 48 Q296 88 302 148" />
      </g>

      {/* ── Layer 4: Facial structure ── */}
      {/* Spectral dark halo behind the face region */}
      <ellipse
        cx="250" cy="130"
        rx="72" ry="80"
        fill="#030000"
        opacity="0.7"
        filter="url(#sp-feather)"
      />

      {/* Brow overhang — heavy shadow ridge above eyes */}
      <path
        d="M206 102 Q222 94 240 100 Q248 102 250 104 Q252 102 260 100 Q278 94 294 102"
        stroke="#120202"
        strokeWidth="6"
        fill="none"
        strokeLinecap="round"
        filter="url(#sp-feather)"
        opacity="0.8"
      />
      {/* Brow highlight edge */}
      <path
        d="M210 103 Q224 96 240 101 Q250 104 260 101 Q276 96 290 103"
        stroke="#1a0303"
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
        opacity="0.5"
      />

      {/* ── Eye sockets — deep orbital voids ── */}
      {/* Left socket: outer penumbra */}
      <ellipse cx="224" cy="126" rx="28" ry="26"
        fill="url(#sp-socketL)"
        filter="url(#sp-feather)" />
      {/* Left socket: inner darkness */}
      <ellipse cx="224" cy="128" rx="17" ry="16"
        fill="#020000" opacity="0.95" />

      {/* Right socket: outer penumbra */}
      <ellipse cx="276" cy="126" rx="28" ry="26"
        fill="url(#sp-socketR)"
        filter="url(#sp-feather)" />
      {/* Right socket: inner darkness */}
      <ellipse cx="276" cy="128" rx="17" ry="16"
        fill="#020000" opacity="0.95" />

      {/* ── Eye glow halos (bloom behind the iris) ── */}
      <ellipse cx="224" cy="126" rx="20" ry="18"
        fill="#7a0000" opacity="0.3"
        filter="url(#sp-fog)" />
      <ellipse cx="276" cy="126" rx="20" ry="18"
        fill="#7a0000" opacity="0.3"
        filter="url(#sp-fog)" />

      {/* ── Eyes: outer ember corona ── */}
      <circle cx="224" cy="126" r="15"
        fill="url(#sp-eyeL)"
        filter="url(#sp-eyeBloom)"
        opacity="0.95" />
      <circle cx="276" cy="126" r="15"
        fill="url(#sp-eyeR)"
        filter="url(#sp-eyeBloom)"
        opacity="0.95" />

      {/* ── Eyes: iris ── */}
      <circle cx="224" cy="126" r="8" fill="#c80000" opacity="0.9" />
      <circle cx="276" cy="126" r="8" fill="#c80000" opacity="0.9" />

      {/* ── Eyes: pupil void ── */}
      <circle cx="224" cy="126" r="4" fill="#000000" />
      <circle cx="276" cy="126" r="4" fill="#000000" />

      {/* ── Eyes: specular — single bright reflection ── */}
      <circle cx="228" cy="121" r="2.4" fill="#ff9090" opacity="0.55" />
      <circle cx="280" cy="121" r="2.4" fill="#ff9090" opacity="0.55" />

      {/* ── Nasal void — whisper of a suggestion ── */}
      <ellipse cx="250" cy="150" rx="6.5" ry="9"
        fill="#030000" opacity="0.55" />

      {/* ── Lower face: sealed, only shadow ── */}
      {/* Cheekbone plane shadows */}
      <path d="M200 140 Q212 152 216 165"
        stroke="#120202" strokeWidth="3" fill="none"
        strokeLinecap="round" opacity="0.4" />
      <path d="M300 140 Q288 152 284 165"
        stroke="#120202" strokeWidth="3" fill="none"
        strokeLinecap="round" opacity="0.4" />
      {/* Chin shadow pool */}
      <ellipse cx="250" cy="176" rx="30" ry="13"
        fill="#030000" opacity="0.5"
        filter="url(#sp-feather)" />

      {/* Spectral tear traces */}
      <path d="M222 134 Q220 148 218 164"
        stroke="#aa0000" strokeWidth="1.2" fill="none"
        strokeLinecap="round" opacity="0.28" />
      <path d="M278 134 Q280 148 282 164"
        stroke="#aa0000" strokeWidth="1.2" fill="none"
        strokeLinecap="round" opacity="0.28" />

      {/* ── Clawed hands ── */}
      {/* Left */}
      <g opacity="0.72" strokeLinecap="round">
        <path d="M130 210 L92 188" stroke="#180404" strokeWidth="5" />
        <path d="M130 210 L88 204" stroke="#180404" strokeWidth="4.5" />
        <path d="M130 210 L90 220" stroke="#180404" strokeWidth="4" />
        <path d="M130 210 L98 234" stroke="#180404" strokeWidth="3.5" />
        {/* highlights */}
        <path d="M130 210 L93 190" stroke="#2e0808" strokeWidth="1.8" />
        <path d="M130 210 L90 206" stroke="#2e0808" strokeWidth="1.4" />
        <path d="M130 210 L92 222" stroke="#2e0808" strokeWidth="1.2" />
      </g>
      {/* Right */}
      <g opacity="0.72" strokeLinecap="round">
        <path d="M370 210 L408 188" stroke="#180404" strokeWidth="5" />
        <path d="M370 210 L412 204" stroke="#180404" strokeWidth="4.5" />
        <path d="M370 210 L410 220" stroke="#180404" strokeWidth="4" />
        <path d="M370 210 L402 234" stroke="#180404" strokeWidth="3.5" />
        <path d="M370 210 L407 190" stroke="#2e0808" strokeWidth="1.8" />
        <path d="M370 210 L410 206" stroke="#2e0808" strokeWidth="1.4" />
        <path d="M370 210 L408 222" stroke="#2e0808" strokeWidth="1.2" />
      </g>

      {/* ── Base mist tendrils ── */}
      <ellipse cx="250" cy="376" rx="105" ry="20"
        fill="#0e0101" opacity="0.75"
        filter="url(#sp-feather)" />
      <ellipse cx="250" cy="385" rx="140" ry="18"
        fill="#080000" opacity="0.55"
        filter="url(#sp-fog)" />
      <ellipse cx="250" cy="395" rx="175" ry="16"
        fill="#040000" opacity="0.35"
        filter="url(#sp-fog)" />
      <ellipse cx="250" cy="406" rx="210" ry="12"
        fill="#020000" opacity="0.2"
        filter="url(#sp-fog)" />

      {/* ── Floating ash particles ── */}
      <circle cx="80"  cy="100" r="1.6" fill="#6b0000" opacity="0.5" />
      <circle cx="145" cy="52"  r="1.1" fill="#550000" opacity="0.4" />
      <circle cx="120" cy="195" r="1.3" fill="#7a0000" opacity="0.4" />
      <circle cx="380" cy="72"  r="1.6" fill="#6b0000" opacity="0.45" />
      <circle cx="415" cy="155" r="1.2" fill="#550000" opacity="0.4" />
      <circle cx="348" cy="225" r="1"   fill="#7a0000" opacity="0.35" />
      <circle cx="58"  cy="275" r="1.5" fill="#550000" opacity="0.3" />
      <circle cx="430" cy="290" r="1.1" fill="#6b0000" opacity="0.35" />
    </svg>
  );
}

function Cemetery() {
  const { state } = useApp();
  const hasData = state.transactions.length > 0;

  const [screenFlash, setScreenFlash] = useState(false);
  useEffect(() => {
    function onExorcise(): void {
      setScreenFlash(true);
      window.setTimeout(() => setScreenFlash(false), 600);
    }
    window.addEventListener('poltergeist:exorcise', onExorcise);
    return () => window.removeEventListener('poltergeist:exorcise', onExorcise);
  }, []);

  function scrollTo(id: string): void {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  }

  return (
    <>
      {screenFlash && <div className="screen-flash" aria-hidden="true" />}

      {/* Faint background silhouettes */}
      <div className="bg-silhouette" aria-hidden="true">👻</div>
      <div className="bg-silhouette" aria-hidden="true">💀</div>
      <div className="bg-silhouette" aria-hidden="true">🕷</div>

      {/* Navigation */}
      <nav className="site-nav" aria-label="Site navigation">
        <span className="nav-brand">☩ POLTERGEIST</span>
        <div className="site-nav-links" role="navigation" aria-label="Page sections">
          <button className="nav-link" onClick={() => scrollTo('hero')}>Home</button>
          <button className="nav-link" onClick={() => scrollTo('upload')}>Upload</button>
          <button className="nav-link" onClick={() => scrollTo('stats')}>Statistics</button>
          <button className="nav-link" onClick={() => scrollTo('graveyard')}>Graveyard</button>
        </div>
        <span className="nav-tagline">the graveyard of zombie subscriptions</span>
      </nav>

      <main className="app">

        {/* ── HERO ── */}
        <section id="hero" className="hero page-section" aria-label="Hero">
          <p className="hero-eyebrow">WARNING — ACTIVE HAUNTING DETECTED</p>
          <h1 className="hero-headline">
            YOUR SUBSCRIPTIONS<span className="headline-break"> </span>ARE HAUNTING YOU.
          </h1>
          <p className="hero-subhead">
            Some payments never die.<br />Some should never have been made.
          </p>
          <SpecterIllustration />
        </section>

        {/* ── Ticker ── */}
        <SubscriptionTicker />

        {/* ── Upload portal ── */}
        <section id="upload" className="page-section" aria-label="Upload your statement">
          <p className="upload-section-label">▸ Open the Portal ◂</p>
          <UploadPanel />
          <SampleDataButton />
        </section>

        {state.error && (
          <div className="error-banner" role="alert">{state.error}</div>
        )}

        {/* ── Results dashboard (shown as soon as data exists) ── */}
        {hasData && (
          <section id="stats" className="page-section">
            <ResultsDashboard />
          </section>
        )}

        <div className="blood-divider" aria-hidden="true" />

        {/* ── Souls saved ── */}
        <SoulsSavedCounter />

        {hasData && state.subscriptions.length === 0 && (
          <p className="empty-cemetery">
            The cemetery is silent — no recurring charges rose from your statement.
          </p>
        )}
        {!hasData && (
          <p className="empty-cemetery">
            The graveyard awaits. Cast your statement into the portal above.
          </p>
        )}

        {/* ── Subscription graveyard ── */}
        {state.subscriptions.length > 0 && (
          <section id="graveyard" className="page-section" aria-label="Detected subscriptions">
            <div className="blood-divider" aria-hidden="true" />
            <p className="cemetery-label" aria-hidden="true">— THE GRAVEYARD —</p>
            <GravestoneList />
          </section>
        )}

        {/* ── Footer ── */}
        <footer className="site-footer">
          <p className="footer-headline">THE GRAVEYARD NEVER FORGETS.</p>
          <p className="footer-tagline">No judgment here. Only ghosts.</p>
          <span className="footer-skull" aria-hidden="true">☠</span>
        </footer>

      </main>

      <GhostGuide />
    </>
  );
}

export default function App() {
  const [summoning, setSummoning] = useState(true);

  return (
    <AppProvider>
      {summoning && <SummoningIntro onDone={() => setSummoning(false)} />}
      <Cemetery />
      <SparkleTrail />
    </AppProvider>
  );
}
