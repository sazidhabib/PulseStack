import React from 'react';
import Link from 'next/link';
import { Activity } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { HeroScrollShowcase } from '@/components/home/hero-scroll-showcase';
import {
  BenefitsSection,
  ProblemSolutionSection,
  WorkflowStepperSection,
} from '@/components/home/landing-sections';

export default function Home() {
  return (
    <div className="relative min-h-screen flex flex-col bg-slate-950 text-slate-100 overflow-x-clip">
      {/* Background ambient lighting */}
      <div className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 h-[600px] w-[900px] rounded-full bg-indigo-600/15 blur-[140px]" />
      <div className="pointer-events-none absolute top-[28rem] -right-40 h-[500px] w-[500px] rounded-full bg-cyan-600/10 blur-[140px]" />

      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-md">
        <div className="max-w-6xl mx-auto w-full px-6 py-4 flex justify-between items-center gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-indigo-600 to-indigo-500 shadow-lg shadow-indigo-600/30">
              <Activity className="h-5 w-5 text-white" />
            </div>
            <span className="text-xl font-bold tracking-tight text-white">
              Pulse<span className="text-indigo-400">Stack</span>
            </span>
          </Link>

          <nav
            aria-label="Home page sections"
            className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-400"
          >
            <a href="#live-simulator" className="hover:text-white transition-colors">
              Live Simulator
            </a>
            <a href="#problem-solution" className="hover:text-white transition-colors">
              Problem &amp; Solution
            </a>
            <a href="#how-it-works" className="hover:text-white transition-colors">
              How It Works
            </a>
            <a href="#benefits" className="hover:text-white transition-colors">
              Benefits
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link href="/login">
              <Button variant="ghost" size="sm" className="text-slate-300 hover:text-white">
                Sign In
              </Button>
            </Link>
            <Link href="/register">
              <Button
                size="sm"
                className="bg-indigo-600 hover:bg-indigo-500 font-semibold shadow-md shadow-indigo-600/30"
              >
                Get Started
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero + Interactive 2D Canvas Stage (Scroll 1 -> 2 -> 3) */}
      <main className="relative z-10 flex-1">
        <HeroScrollShowcase />

        {/* Problem vs Solution */}
        <ProblemSolutionSection />

        {/* 3-Step Interactive Workflow */}
        <WorkflowStepperSection />

        {/* User Benefits & Bottom CTA */}
        <BenefitsSection />
      </main>

      {/* Footer */}
      <footer className="relative z-10 max-w-6xl mx-auto w-full px-6 py-8 border-t border-slate-800/80 text-center text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-3">
        <span>
          &copy; {new Date().getFullYear()} PulseStack — Enterprise Multi-Tenant Background Job &amp; Health Monitoring SaaS
        </span>
        <div className="flex items-center gap-4 text-slate-400">
          <Link href="/login" className="hover:text-white transition-colors">
            Sign In
          </Link>
          <Link href="/register" className="hover:text-white transition-colors">
            Register
          </Link>
        </div>
      </footer>
    </div>
  );
}
