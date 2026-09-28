import React, { useState } from 'react';
import { X, Calendar, Download, Check, Sparkles, Clock, Globe, ArrowRight, Share2 } from 'lucide-react';
import { AdItem, CampaignSummary } from '../types/ad';

interface ScheduleModalProps {
  isOpen: boolean;
  onClose: () => void;
  campaign: CampaignSummary;
  ads: AdItem[];
}

export const ScheduleModal: React.FC<ScheduleModalProps> = ({
  isOpen,
  onClose,
  campaign,
  ads,
}) => {
  const [activeTab, setActiveTab] = useState<'calendar' | 'export' | 'channels'>('calendar');
  const [downloaded, setDownloaded] = useState(false);

  if (!isOpen) return null;

  const sampleDays = [
    { day: 'Mon', date: 'Oct 02', posts: ['LinkedIn 08:30 AM · Tech Hook', 'X 02:00 PM · Stat Breakdown'] },
    { day: 'Tue', date: 'Oct 03', posts: ['Instagram 12:45 PM · 4-Stage Carousel', 'TikTok 05:00 PM · ASMR Breakdown'] },
    { day: 'Wed', date: 'Oct 04', posts: ['LinkedIn 08:30 AM · Case Study', 'Facebook 09:00 AM · Lead Gen Offer'] },
    { day: 'Thu', date: 'Oct 05', posts: ['X 11:15 AM · Threat Model Whitepaper', 'Instagram 01:00 PM · Customer Story'] },
    { day: 'Fri', date: 'Oct 06', posts: ['LinkedIn 09:00 AM · Policy Engine Guide', 'TikTok 04:30 PM · Live Red Team Lab'] },
    { day: 'Sat', date: 'Oct 07', posts: ['Instagram 10:30 AM · Weekend Digest & Quotes'] },
    { day: 'Sun', date: 'Oct 08', posts: ['X 06:00 PM · Weekly Recap Thread'] },
  ];

  const handleExportJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify({ campaign, ads }, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `${campaign.brandName.toLowerCase()}-campaign-ad-deck.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 2500);
  };

  const handleExportCsv = () => {
    const headers = ['Platform', 'Headline', 'Primary Text', 'CTA', 'Hashtags', 'Schedule Day', 'Schedule Time'];
    const rows = ads.map((a) => [
      `"${a.platform}"`,
      `"${a.copy.headline.replace(/"/g, '""')}"`,
      `"${a.copy.primaryText.replace(/"/g, '""')}"`,
      `"${a.copy.callToAction}"`,
      `"${a.copy.hashtags.join(' ')}"`,
      `"${a.suggestedSchedule.day}"`,
      `"${a.suggestedSchedule.time}"`,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', encodeURI(csvContent));
    downloadAnchor.setAttribute('download', `${campaign.brandName.toLowerCase()}-ads-schedule.csv`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 2500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-3xl bg-white rounded-2xl p-6 sm:p-7 shadow-2xl border border-slate-200 text-left max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 uppercase tracking-wider">
                Full Plan Unlocked
              </span>
              <h3 className="text-lg font-bold text-slate-900">
                {campaign.totalPostsPlanned}+ Posts Content Plan & Schedule
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Cross-platform distribution mapped for {campaign.brandName} · {campaign.industry}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Nav */}
        <div className="flex items-center gap-2 pt-4 border-b border-slate-100 pb-3 text-xs font-semibold">
          <button
            onClick={() => setActiveTab('calendar')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              activeTab === 'calendar'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Posting Cadence & Calendar
          </button>
          <button
            onClick={() => setActiveTab('export')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              activeTab === 'export'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Export Full Deck (CSV / JSON)
          </button>
          <button
            onClick={() => setActiveTab('channels')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              activeTab === 'channels'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Connected Distribution Channels
          </button>
        </div>

        {/* Tab Content: Calendar */}
        {activeTab === 'calendar' && (
          <div className="py-4 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Week 1 Peak Engagement Distribution:</span>
              <span className="font-semibold text-slate-800">
                Target: {campaign.recommendedSchedule}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
              {sampleDays.map((item, idx) => (
                <div key={idx} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-900 border-b border-slate-200 pb-1.5">
                    <span>{item.day}</span>
                    <span className="text-[11px] font-normal text-slate-500">{item.date}</span>
                  </div>
                  <div className="space-y-1.5">
                    {item.posts.map((p, pIdx) => (
                      <div
                        key={pIdx}
                        className="text-[11px] leading-tight text-slate-700 bg-white p-1.5 rounded-lg border border-slate-200 shadow-2xs"
                      >
                        {p}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab Content: Export */}
        {activeTab === 'export' && (
          <div className="py-4 space-y-4">
            <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200/80 text-xs text-amber-900 space-y-1">
              <div className="font-bold">Ready for Direct Import</div>
              <p>
                Download your generated ad copies, visual parameters, CTAs, and posting schedule in clean
                CSV format (for Hootsuite, Buffer, Sprout Social, or Meta Ads Manager) or JSON format.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                onClick={handleExportCsv}
                className="p-4 rounded-xl border border-slate-200 hover:border-slate-400 bg-white hover:bg-slate-50 text-left transition-all group flex flex-col justify-between"
              >
                <div>
                  <div className="text-sm font-bold text-slate-900 group-hover:text-blue-600 transition-colors flex items-center justify-between">
                    <span>Export CSV Spreadsheet</span>
                    <Download className="w-4 h-4 text-slate-400" />
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Columns: Platform, Headline, Body, CTA, Hashtags, Time
                  </p>
                </div>
                <div className="text-[11px] font-semibold text-slate-800 mt-4 flex items-center gap-1">
                  Download .csv <ArrowRight className="w-3 h-3" />
                </div>
              </button>

              <button
                onClick={handleExportJson}
                className="p-4 rounded-xl border border-slate-200 hover:border-slate-400 bg-white hover:bg-slate-50 text-left transition-all group flex flex-col justify-between"
              >
                <div>
                  <div className="text-sm font-bold text-slate-900 group-hover:text-blue-600 transition-colors flex items-center justify-between">
                    <span>Export Full JSON Deck</span>
                    <Download className="w-4 h-4 text-slate-400" />
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Structured data with design schemas, color palettes & diagram nodes
                  </p>
                </div>
                <div className="text-[11px] font-semibold text-slate-800 mt-4 flex items-center gap-1">
                  Download .json <ArrowRight className="w-3 h-3" />
                </div>
              </button>
            </div>

            {downloaded && (
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 bg-emerald-50 p-2.5 rounded-lg border border-emerald-200 animate-fade-in">
                <Check className="w-4 h-4" />
                <span>Export generated successfully! Check your downloads folder.</span>
              </div>
            )}
          </div>
        )}

        {/* Tab Content: Channels */}
        {activeTab === 'channels' && (
          <div className="py-4 space-y-3">
            <p className="text-xs text-slate-600">
              Native automates creative adaptation and format sizing across 5 primary channels:
            </p>
            <div className="space-y-2">
              {[
                { name: 'LinkedIn Sponsored Content', format: 'Single Image / Carousel 4:5', status: 'Ready' },
                { name: 'Instagram Feed & Stories', format: '1:1 Square & 9:16 Vertical Video', status: 'Ready' },
                { name: 'X (Twitter) Promoted Cards', format: '16:9 Landscape Card with Lead Gen', status: 'Ready' },
                { name: 'Facebook Feed & Link Ads', format: '1:1 with Custom Headline CTA', status: 'Ready' },
                { name: 'TikTok In-Feed Video Ads', format: '9:16 Full Screen Vertical Mockup', status: 'Ready' },
              ].map((c, i) => (
                <div
                  key={i}
                  className="p-3 rounded-xl border border-slate-200 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-900">{c.name}</div>
                    <div className="text-[11px] text-slate-500">{c.format}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {c.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
