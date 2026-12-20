import React from 'react';
import { ArrowRight, Trash2, Flame, Droplets, HardHat } from 'lucide-react';
import { Button } from '../common/Button';

interface LandingPageProps {
  onNavigateToReport: () => void;
  onNavigateToDashboard: () => void;
  hasActiveReport?: boolean;
}

const INCIDENT_TYPES = [
  {
    icon: Trash2,
    label: 'Garbage accumulation',
  },
  {
    icon: Flame,
    label: 'Open burning / smoke',
  },
  {
    icon: Droplets,
    label: 'Sewage / stagnant water',
  },
  {
    icon: HardHat,
    label: 'Construction dust / debris',
  },
];

const STEPS = [
  {
    num: '01',
    title: 'Photo & place',
    description:
      'Add a photo of what you see, write a brief note, and pick your locality or fetch an approximate pin.',
  },
  {
    num: '02',
    title: "AI describes what's visible",
    description:
      'An advisory draft lists visible evidence and uncertainties—it never guesses chemicals, culprits, or AQI.',
  },
  {
    num: '03',
    title: 'You review & pick the authority',
    description:
      'Edit the category and summary until they match what you saw, then choose the suggested authority channel.',
  },
  {
    num: '04',
    title: 'You send / share',
    description:
      'Open a prefilled Gmail compose or official portal and submit it yourself. Social drafts stay optional and separate.',
  },
];

const WONTS = [
  {
    title: 'Never sends or posts for you',
    detail:
      'Opening Gmail, an official portal, or a social draft never submits anything. You stay in control of the final button.',
  },
  {
    title: 'Never claims a violation or culprit from a photo',
    detail:
      'A photograph shows visible conditions only. It cannot prove pollutant chemistry, legal guilt, health harm, or AQI.',
  },
  {
    title: 'Never shows your contact details publicly',
    detail:
      'Evidence lives in private storage with no public all-reports feed. Public social drafts omit names, phones, emails, landmarks, and exact coordinates.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  onNavigateToReport,
  onNavigateToDashboard,
  hasActiveReport = false,
}) => {
  return (
    <div className="animate-fade-in">
      {/* DARK CIVIC ALERT HERO */}
      <section className="bg-ink text-paper">
        <div className="max-w-journal mx-auto px-4 sm:px-6 py-16 md:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-7 space-y-6 min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.06em] text-accent">
                Independent citizen reporting · Delhi pilot
              </p>

              <h1 className="font-display font-bold text-[2.125rem] md:text-[2.75rem] leading-[1.08] tracking-[-0.02em] text-paper">
                Saw garbage, smoke or sewage? Report it properly in two minutes.
              </h1>

              <p className="text-base leading-[1.6] text-paper/75 max-w-[54ch]">
                Upload a photo, review a calm AI description of what is visible, and prepare a structured complaint to the right authority that <em>you</em> send.
              </p>

              <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2">
                <Button
                  size="lg"
                  variant="primary"
                  onClick={onNavigateToReport}
                  rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
                  className="w-full sm:w-auto"
                >
                  Report an incident
                </Button>

                <button
                  type="button"
                  onClick={onNavigateToDashboard}
                  className="btn-press min-h-[48px] px-5 py-3 text-base font-medium rounded-lg border border-paper/45 bg-transparent text-paper hover:bg-paper/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-paper focus-visible:outline-offset-2 w-full sm:w-auto"
                >
                  {hasActiveReport ? 'Open active report' : 'Open my report'}
                </button>
              </div>
            </div>

            {/* White incident ticket preview */}
            <div className="lg:col-span-5 min-w-0">
              <figure
                aria-label="Example report card preview"
                className="bg-surface text-ink border border-line border-l-4 border-l-accent rounded-xl p-5 sm:p-6 space-y-5 shadow-elevated"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-line">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="font-mono text-xs font-medium text-ink-2 bg-paper-sunken border border-line px-2.5 py-1 rounded-md tabular-nums">
                      NG-2026-SAMPLE
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.04em] text-accent bg-accent-soft border border-accent/30 px-2 py-0.5 rounded-full">
                      <span className="w-1.5 h-1.5 rounded-full bg-accent" aria-hidden="true" />
                      OPEN
                    </span>
                  </div>
                  <span className="text-xs font-medium uppercase tracking-[0.06em] text-ink-muted shrink-0">
                    Example
                  </span>
                </div>

                <div className="space-y-4">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-[0.06em] text-ink-muted mb-1">
                      Category
                    </p>
                    <p className="font-display font-bold text-lg text-ink leading-snug">
                      Garbage accumulation
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-medium uppercase tracking-[0.06em] text-ink-muted mb-1">
                      Locality
                    </p>
                    <p className="text-sm text-ink-2">
                      Bhalswa Dairy, North West Delhi
                    </p>
                  </div>

                  <div className="pt-3 border-t border-line flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-ink-muted">Channel status</span>
                    <span className="inline-flex items-center text-xs font-medium text-warning bg-warning-soft border border-warning/30 px-2.5 py-1 rounded-full">
                      Email opened — not sent yet
                    </span>
                  </div>
                </div>
              </figure>
            </div>
          </div>
        </div>
      </section>

      {/* INCIDENT TYPES ROW */}
      <section aria-label="Common incident types" className="bg-paper-sunken border-b border-line">
        <div className="max-w-journal mx-auto px-4 sm:px-6 py-6 sm:py-8">
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {INCIDENT_TYPES.map(({ icon: Icon, label }) => (
              <li
                key={label}
                className="flex items-center gap-3 bg-surface border border-line rounded-lg px-4 py-3 text-sm font-medium text-ink min-w-0"
              >
                <Icon className="w-4 h-4 text-ink-2 shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="border-b border-line">
        <div className="max-w-journal mx-auto px-4 sm:px-6 py-16 md:py-24 space-y-10">
          <div className="max-w-[58ch] space-y-2">
            <p className="text-xs font-medium uppercase tracking-[0.06em] text-ink-muted">
              How it works
            </p>
            <h2 className="font-display font-bold text-[1.75rem] md:text-[2rem] leading-[1.15] tracking-[-0.015em] text-ink">
              Four steps, with you reviewing every word.
            </h2>
          </div>

          <ol className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 border-t border-line">
            {STEPS.map((step, index) => (
              <li
                key={step.num}
                className={`py-8 space-y-3 border-b border-line lg:border-b-0 md:pr-6 ${
                  index % 2 === 1 ? 'md:pl-6 md:border-l md:border-line' : 'md:pl-0'
                } ${
                  index === 0
                    ? 'lg:pl-0 lg:border-l-0'
                    : 'lg:pl-6 lg:border-l lg:border-line'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="font-display font-bold text-4xl leading-none text-accent tabular-nums block"
                >
                  {step.num}
                </span>
                <h3 className="font-display font-bold text-lg leading-[1.3] text-ink">
                  {step.title}
                </h3>
                <p className="text-sm leading-[1.6] text-ink-muted">
                  {step.description}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* WHAT NIGRANI WON'T DO */}
      <section className="border-b border-line bg-paper-sunken">
        <div className="max-w-journal mx-auto px-4 sm:px-6 py-16 md:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-4 space-y-3">
              <p className="text-xs font-medium uppercase tracking-[0.06em] text-ink-muted">
                Guardrails
              </p>
              <h2 className="font-display font-bold text-[1.75rem] md:text-[2rem] leading-[1.15] tracking-[-0.015em] text-ink">
                What Nigrani won&apos;t do
              </h2>
              <p className="text-sm leading-[1.6] text-ink-2">
                An independent civic record works only when it stays honest about its limits.
              </p>
            </div>

            <ul className="lg:col-span-8 divide-y divide-line border-t border-b border-line">
              {WONTS.map((item) => (
                <li key={item.title} className="py-6 grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-6">
                  <h3 className="sm:col-span-5 text-base font-semibold text-ink leading-snug">
                    {item.title}
                  </h3>
                  <p className="sm:col-span-7 text-sm leading-[1.6] text-ink-2">
                    {item.detail}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* PILOT CALLOUT */}
      <section>
        <div className="max-w-journal mx-auto px-4 sm:px-6 py-16 md:py-24">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-2 max-w-[58ch]">
              <p className="text-xs font-medium uppercase tracking-[0.06em] text-ink-muted">
                Delhi pilot
              </p>
              <h2 className="font-display font-bold text-2xl md:text-[1.75rem] leading-[1.2] text-ink">
                Start with a clear photo and your locality.
              </h2>
              <p className="text-sm leading-[1.6] text-ink-2">
                No account is required. You get a private reference and access key, or you can optionally sign in with Google to keep reports together.
              </p>
            </div>

            <Button
              size="lg"
              variant="secondary"
              onClick={onNavigateToReport}
              rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
              className="w-full md:w-auto shrink-0"
            >
              Report an incident
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
};
