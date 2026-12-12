'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import Link from 'next/link';
import { ArrowDown, CheckCircle2, ShieldCheck, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DemoLaunchButton } from '@/components/home/demo-launch-button';
import {
  TelemetryCanvas,
  type SimulationScenario,
} from '@/components/home/telemetry-canvas';

const SCENARIO_ORDER: SimulationScenario[] = ['healthy', 'outage', 'isolation'];

const STICKY_TOP_OFFSET = 69;

/**
 * Wraps the hero section in a sticky desktop scroll track so mouse scrolling
 * smoothly steps the 2D Canvas through all 3 modes:
 *   1. Healthy Stream  ->  2. Outage & Alerting  ->  3. Tenant Isolation
 * before naturally unpinning into the next section (#problem-solution).
 */
export function HeroScrollShowcase() {
  const trackRef = useRef<HTMLElement | null>(null);
  const [scrollStage, setScrollStage] = useState<number>(0);
  const [scrollProgress, setScrollProgress] = useState<number>(0);
  const [manualScenario, setManualScenario] = useState<SimulationScenario | null>(null);
  const [isDesktop, setIsDesktop] = useState<boolean>(false);

  useEffect(() => {
    const compute = () => {
      const desktop = window.innerWidth >= 1024;
      setIsDesktop(desktop);

      const el = trackRef.current;
      if (!el || !desktop) {
        setScrollProgress(0);
        return;
      }

      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const stickyHeight = Math.max(400, vh - STICKY_TOP_OFFSET);
      const maxScroll = Math.max(1, rect.height - stickyHeight);
      const p = Math.max(0, Math.min(1, (STICKY_TOP_OFFSET - rect.top) / maxScroll));

      setScrollProgress(p);
      const nextStage = Math.min(2, Math.floor(p * 3));
      setScrollStage((prev) => {
        if (prev !== nextStage) {
          setManualScenario(null);
        }
        return nextStage;
      });
    };

    let rafId = 0;
    const onScrollOrResize = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(compute);
    };

    const initId = requestAnimationFrame(compute);
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });

    return () => {
      cancelAnimationFrame(initId);
      cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, []);

  const handleRequestScenario = useCallback(
    (target: SimulationScenario) => {
      const idx = SCENARIO_ORDER.indexOf(target);
      if (idx < 0) return;

      const el = trackRef.current;
      if (isDesktop && el) {
        const rect = el.getBoundingClientRect();
        const vh = window.innerHeight || 800;
        const stickyHeight = Math.max(400, vh - STICKY_TOP_OFFSET);
        const maxScroll = Math.max(1, rect.height - stickyHeight);
        const trackDocTop = window.scrollY + rect.top;
        // Target center of the chosen 1/3 band (or near end for 3rd band)
        const targetFraction = idx === 0 ? 0.12 : idx === 1 ? 0.5 : 0.84;
        const targetScrollY = Math.max(
          0,
          trackDocTop - STICKY_TOP_OFFSET + targetFraction * maxScroll
        );

        setManualScenario(null);
        setScrollStage(idx);
        window.scrollTo({ top: targetScrollY, behavior: 'smooth' });
      } else {
        setManualScenario(target);
        setScrollStage(idx);
      }
    },
    [isDesktop]
  );

  const activeScenario = manualScenario ?? SCENARIO_ORDER[scrollStage] ?? 'healthy';

  return (
    <section
      ref={trackRef}
      className="relative lg:h-[260vh]"
      aria-label="Hero interactive pipeline showcase"
    >
      <div className="max-w-6xl mx-auto w-full px-6 pt-10 pb-16 lg:py-8 lg:sticky lg:top-[69px] lg:min-h-[calc(100vh-69px)] flex items-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center w-full">
          {/* Left: Clear Purpose & Action CTAs */}
          <div className="lg:col-span-5 flex flex-col items-start gap-5 text-left">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-indigo-500/10 text-indigo-300 border border-indigo-500/25 shadow-sm">
              <span className="flex h-2 w-2 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              Multi-Tenant Uptime &amp; Job Telemetry
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.12]">
              Catch API Outages in Seconds —{' '}
              <span className="bg-gradient-to-r from-indigo-400 via-indigo-300 to-cyan-400 bg-clip-text text-transparent">
                Before Users Notice
              </span>
            </h1>

            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              PulseStack automatically pings your critical endpoints in the background, streams live response latencies over WebSockets, logs incidents the moment a service degrades, and dispatches cryptographically signed webhooks.
            </p>

            {/* Quick Clarity Bullets */}
            <ul className="space-y-2 text-xs sm:text-sm text-slate-400">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 flex-shrink-0" />
                <span>Scheduled BullMQ workers check endpoints every 60s–900s</span>
              </li>
              <li className="flex items-center gap-2">
                <Zap className="h-4 w-4 text-indigo-400 flex-shrink-0" />
                <span>Sub-second WebSocket updates with zero manual refreshing</span>
              </li>
              <li className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-cyan-400 flex-shrink-0" />
                <span>Row-level orgId isolation &amp; HMAC-SHA256 webhook alerts</span>
              </li>
            </ul>

            {/* Action CTAs */}
            <div className="flex flex-wrap gap-3 items-center pt-1">
              <DemoLaunchButton className="bg-gradient-to-r from-indigo-600 to-indigo-500 font-bold shadow-xl shadow-indigo-600/30 hover:from-indigo-500 hover:to-indigo-400 text-white px-7" />

              <Link href="/register">
                <Button
                  size="lg"
                  variant="outline"
                  className="border-slate-700 bg-slate-900/60 font-semibold hover:bg-slate-800"
                >
                  Create Organization
                </Button>
              </Link>
            </div>

            <a
              href="#problem-solution"
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-indigo-300 transition-colors"
            >
              <ArrowDown className="h-3.5 w-3.5" />
              {isDesktop
                ? 'Scroll to step through modes 1 → 3, then explore Problem & Solution'
                : 'See what problem PulseStack solves & how it works'}
            </a>
          </div>

          {/* Right: Interactive 2D Canvas Pipeline Simulator */}
          <div className="lg:col-span-7 w-full">
            <TelemetryCanvas
              controlledScenario={activeScenario}
              scrollProgress={isDesktop ? scrollProgress : undefined}
              onRequestScenario={handleRequestScenario}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
