import React from 'react';
import { ShieldCheck, AlertCircle, EyeOff, FileText } from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer className="bg-slate-900 text-slate-400 mt-20 border-t border-slate-800 text-sm">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pb-10 border-b border-slate-800">
          {/* Column 1: Mission & Trust */}
          <div>
            <div className="flex items-center gap-2 text-white font-semibold text-base mb-3">
              <ShieldCheck className="w-5 h-5 text-brand-400" />
              <span>Nigrani AI</span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              An independent civic utility designed to assist Delhi and NCR residents in documenting visible environmental incidents, structuring factual grievance drafts, and tracking reporting steps truthfully.
            </p>
          </div>

          {/* Column 2: Guardrails & Disclaimers */}
          <div>
            <h4 className="text-white font-medium text-xs uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 text-amber-400" />
              Product Truth & Integrity
            </h4>
            <ul className="text-xs space-y-2 text-slate-400">
              <li>• Not a government agency or municipal portal.</li>
              <li>• AI descriptions are advisory; photo alone cannot prove pollutant chemical source or legal guilt.</li>
              <li>• You review and send your own complaints via official email or MCD portals.</li>
            </ul>
          </div>

          {/* Column 3: Privacy & Evidence */}
          <div>
            <h4 className="text-white font-medium text-xs uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <EyeOff className="w-4 h-4 text-emerald-400" />
              Citizen Privacy First
            </h4>
            <ul className="text-xs space-y-2 text-slate-400">
              <li>• Uploaded evidence is stored in private object storage.</li>
              <li>• No public directory or open browsing of resident reports.</li>
              <li>• Public social sharing requires explicit, separate opt-in consent and operator redaction of PII.</li>
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-4">
          <p>© 2026 Nigrani AI · Civic Environmental Reporting Assistant (Pilot Edition)</p>
          <div className="flex items-center gap-4 text-slate-400">
            <span className="flex items-center gap-1">
              <FileText className="w-3.5 h-3.5" />
              <span>API Contract v1 Compliant</span>
            </span>
            <span>•</span>
            <span>Delhi NCR Pilot</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
