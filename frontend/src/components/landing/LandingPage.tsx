import React from 'react';
import {
  ShieldAlert,
  Flame,
  Trash2,
  FileCheck2,
  ArrowRight,
  Eye,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Send,
  MapPin,
  Sparkles,
} from 'lucide-react';
import { Button } from '../common/Button';
import { Card } from '../common/Card';
import { Badge } from '../common/Badge';

interface LandingPageProps {
  onNavigateToReport: () => void;
  onNavigateToDashboard: () => void;
  hasActiveReport?: boolean;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onNavigateToReport,
  onNavigateToDashboard,
  hasActiveReport = false,
}) => {
  return (
    <div className="space-y-16 sm:space-y-24 py-8 sm:py-14 animate-fade-in">
      {/* HERO SECTION */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 text-center space-y-6">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-50 border border-brand-200 text-brand-900 text-xs font-semibold">
          <Sparkles className="w-3.5 h-3.5 text-brand-600" />
          <span>Independent Citizen Environmental Tool · Delhi NCR Pilot</span>
        </div>

        <h1 className="text-3xl sm:text-5xl md:text-6xl font-extrabold text-slate-900 tracking-tight leading-[1.15]">
          Turn Visible Pollution Evidence Into <span className="text-brand-700 underline decoration-brand-300 underline-offset-6">Factual Grievances</span>
        </h1>

        <p className="max-w-2xl mx-auto text-base sm:text-lg text-slate-600 leading-relaxed font-normal">
          Document open waste burning, smoke plumes, and garbage accumulation with photographic evidence. Nigrani AI helps residents draft verified civic complaints and track action transparently.
        </p>

        {/* Hero CTAs */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 pt-4">
          <Button
            size="lg"
            variant="primary"
            onClick={onNavigateToReport}
            rightIcon={<ArrowRight className="w-4 h-4" />}
            className="w-full sm:w-auto text-base px-6 py-3.5 shadow-md shadow-brand-700/10"
          >
            Report an Incident Now
          </Button>

          <Button
            size="lg"
            variant="outline"
            onClick={onNavigateToDashboard}
            className="w-full sm:w-auto text-base px-6 py-3.5 border-slate-300 text-slate-800"
          >
            {hasActiveReport ? 'View Active Report Status' : 'Track Existing Report'}
          </Button>
        </div>

        {/* Trust Badges Bar */}
        <div className="pt-6 border-t border-slate-200/80 max-w-3xl mx-auto grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs text-slate-600 text-left sm:text-center">
          <div className="flex items-center sm:justify-center gap-2">
            <Lock className="w-4 h-4 text-brand-600 shrink-0" />
            <span>Private Evidence</span>
          </div>
          <div className="flex items-center sm:justify-center gap-2">
            <Eye className="w-4 h-4 text-brand-600 shrink-0" />
            <span>Advisory AI Only</span>
          </div>
          <div className="flex items-center sm:justify-center gap-2">
            <Send className="w-4 h-4 text-brand-600 shrink-0" />
            <span>You Send Complaints</span>
          </div>
          <div className="flex items-center sm:justify-center gap-2">
            <ShieldAlert className="w-4 h-4 text-brand-600 shrink-0" />
            <span>No Automated Spam</span>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS SECTION */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 space-y-8">
        <div className="text-center space-y-2">
          <Badge variant="brand" size="sm">Structured Citizen Workflow</Badge>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            How Nigrani AI Works
          </h2>
          <p className="text-sm text-slate-600 max-w-xl mx-auto">
            A clear, 4-step path from spotting an incident to official grievance handoff and public awareness.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          {/* Step 1 */}
          <Card className="p-5 space-y-3 border-slate-200/90 relative">
            <div className="w-8 h-8 rounded-lg bg-brand-50 text-brand-700 font-bold flex items-center justify-center text-sm border border-brand-100">
              1
            </div>
            <h3 className="font-semibold text-slate-900 text-base">Capture & Describe</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Snap a clear photo of the incident (smoke, burning pile, or garbage dump) and describe what you observed with locality details.
            </p>
          </Card>

          {/* Step 2 */}
          <Card className="p-5 space-y-3 border-slate-200/90 relative">
            <div className="w-8 h-8 rounded-lg bg-brand-50 text-brand-700 font-bold flex items-center justify-center text-sm border border-brand-100">
              2
            </div>
            <h3 className="font-semibold text-slate-900 text-base">Advisory AI Analysis</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Google Gemini / ADK analyzes observable evidence and uncertainty bands. You review and correct any misclassification.
            </p>
          </Card>

          {/* Step 3 */}
          <Card className="p-5 space-y-3 border-slate-200/90 relative">
            <div className="w-8 h-8 rounded-lg bg-brand-50 text-brand-700 font-bold flex items-center justify-center text-sm border border-brand-100">
              3
            </div>
            <h3 className="font-semibold text-slate-900 text-base">Official Handoff</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Generates prefilled email drafts or MCD portal text. You review and manually send the grievance from your own account.
            </p>
          </Card>

          {/* Step 4 */}
          <Card className="p-5 space-y-3 border-slate-200/90 relative">
            <div className="w-8 h-8 rounded-lg bg-brand-50 text-brand-700 font-bold flex items-center justify-center text-sm border border-brand-100">
              4
            </div>
            <h3 className="font-semibold text-slate-900 text-base">Awareness & Tracking</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Separately opt in to public social posts (sanitized of PII). Track truthful workflow statuses in your private session.
            </p>
          </Card>
        </div>
      </section>

      {/* IN-SCOPE VS LIMITATIONS SECTION */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="bg-slate-900 text-white rounded-2xl p-6 sm:p-10 space-y-8">
          <div className="space-y-2">
            <span className="text-xs font-mono font-semibold text-emerald-400 uppercase tracking-widest">
              Guardrails & Product Truth
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Honest Capabilities & Honest Limits
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
              Nigrani AI prioritizes civic safety, privacy, and scientific integrity over exaggerated claims.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            {/* IN SCOPE */}
            <div className="bg-slate-800/80 rounded-xl p-5 border border-slate-700 space-y-3">
              <div className="flex items-center gap-2 text-emerald-400 font-semibold text-sm">
                <CheckCircle2 className="w-4 h-4" />
                <span>What Nigrani AI Covers</span>
              </div>
              <ul className="text-xs space-y-2.5 text-slate-300">
                <li className="flex items-start gap-2">
                  <Flame className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span><strong>Suspected open waste burning</strong>: Document smoke plumes and actively smoldering roadside or landfill piles.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Trash2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Garbage accumulation</strong>: Major uncollected municipal waste piles on streets or vacant plots.</span>
                </li>
                <li className="flex items-start gap-2">
                  <FileCheck2 className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                  <span><strong>Overflowing dumpsters</strong>: Bins overflowing into residential or commercial walkways.</span>
                </li>
              </ul>
            </div>

            {/* WHAT WE DO NOT DO */}
            <div className="bg-slate-800/80 rounded-xl p-5 border border-slate-700 space-y-3">
              <div className="flex items-center gap-2 text-amber-400 font-semibold text-sm">
                <AlertTriangle className="w-4 h-4" />
                <span>Transparent Scientific Limits</span>
              </div>
              <ul className="text-xs space-y-2.5 text-slate-300">
                <li className="flex items-start gap-2">
                  <span className="text-rose-400 font-bold shrink-0">✕</span>
                  <span><strong>No fake AQI / PM2.5 readings</strong>: A single photo cannot measure chemical gas concentrations or exact microgram air quality.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-rose-400 font-bold shrink-0">✕</span>
                  <span><strong>No legal culprit accusations</strong>: AI cannot determine legal guilt or ownership of property from a photo.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-rose-400 font-bold shrink-0">✕</span>
                  <span><strong>No automated bot submissions</strong>: You maintain full control and manually send your official grievance.</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* LOCAL DELHI PILOT CALLOUT */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="border border-brand-200 bg-brand-50/40 rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="space-y-1.5 text-center sm:text-left">
            <div className="flex items-center justify-center sm:justify-start gap-2 text-brand-800 font-semibold text-sm">
              <MapPin className="w-4 h-4 text-brand-600" />
              <span>Pilot Focus: Delhi & NCR Neighborhoods</span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 max-w-xl">
              Focusing on key hotspots including Bhalswa, Ghazipur, Narela, Bawana, and surrounding residential colonies to establish evidence-backed civic response.
            </p>
          </div>

          <Button
            size="md"
            variant="primary"
            onClick={onNavigateToReport}
            className="shrink-0 w-full sm:w-auto"
          >
            File Delhi Incident
          </Button>
        </div>
      </section>
    </div>
  );
};
