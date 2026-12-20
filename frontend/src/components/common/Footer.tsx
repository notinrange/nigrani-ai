import React from 'react';

export const Footer: React.FC = () => {
  return (
    <footer className="bg-ink text-paper mt-16 sm:mt-24 border-t border-ink-2">
      <div className="max-w-journal mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-10 pb-10 border-b border-paper/15">
          {/* Column 1: Mission */}
          <div className="space-y-3">
            <div className="flex items-baseline gap-1.5">
              <span className="font-display font-bold text-xl tracking-tight text-paper">
                Nigrani
              </span>
              <span className="font-sans font-medium text-xs tracking-[0.08em] uppercase text-paper/75">
                AI
              </span>
            </div>
            <p className="text-sm text-paper/80 leading-relaxed max-w-[38ch]">
              An independent citizen reporting assistant that helps residents document visible environmental incidents and draft complaints they send themselves.
            </p>
          </div>

          {/* Column 2: Product Truth */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-[0.06em] text-accent">
              Independent &amp; honest
            </h4>
            <ul className="text-sm space-y-2 text-paper/80 leading-relaxed">
              <li>Not a government agency or municipal portal.</li>
              <li>AI descriptions are advisory; a photo cannot prove pollutant chemistry, culprit, or legal violation.</li>
              <li>You review and send every complaint from your own account.</li>
            </ul>
          </div>

          {/* Column 3: Privacy */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-[0.06em] text-accent">
              Privacy by default
            </h4>
            <ul className="text-sm space-y-2 text-paper/80 leading-relaxed">
              <li>Evidence photos are stored in private storage.</li>
              <li>No public directory or global feed of citizen reports.</li>
              <li>Optional location lookup uses © OpenStreetMap contributors.</li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row sm:items-center justify-between text-xs text-paper/75 gap-3">
          <p>© 2026 Nigrani AI · Independent citizen reporting tool (Delhi pilot)</p>
          <p>Optional area lookup attribution: © OpenStreetMap contributors</p>
        </div>
      </div>
    </footer>
  );
};
