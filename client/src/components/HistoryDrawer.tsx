import { useState } from 'react';
import { Clock, Download, ExternalLink, FileText, Trash2, X } from 'lucide-react';
import type { DownloadRecord, SavedBrochure } from '../types/brochure';

interface HistoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  brochures: SavedBrochure[];
  downloads: DownloadRecord[];
  onLoadBrochure: (brochure: SavedBrochure) => void;
  onDeleteBrochure: (id: string) => void;
}

export function HistoryDrawer({
  isOpen,
  onClose,
  brochures,
  downloads,
  onLoadBrochure,
  onDeleteBrochure,
}: HistoryDrawerProps) {
  const [tab, setTab] = useState<'saved' | 'downloads'>('saved');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        <div className="p-5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Brochure Library & History</h2>
            <p className="text-xs text-slate-500">Access saved brochures and PDF export history</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-5 pt-3 border-b border-slate-200 flex gap-4">
          <button
            onClick={() => setTab('saved')}
            className={`pb-2.5 text-xs font-semibold border-b-2 transition ${
              tab === 'saved'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Saved Brochures ({brochures.length})
          </button>
          <button
            onClick={() => setTab('downloads')}
            className={`pb-2.5 text-xs font-semibold border-b-2 transition ${
              tab === 'downloads'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Download History ({downloads.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {tab === 'saved' ? (
            brochures.length === 0 ? (
              <div className="text-center py-12 text-xs text-slate-500">
                <FileText className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                No saved brochures yet. Generate and save a brochure to see it here.
              </div>
            ) : (
              brochures.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 p-3.5 hover:border-indigo-300 transition space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 truncate">{item.title}</h3>
                      <p className="text-[11px] text-slate-500 truncate">{item.sourceUrl}</p>
                    </div>
                    <button
                      onClick={() => onDeleteBrochure(item.id)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title="Delete brochure"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
                    <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-indigo-700">
                      {item.pageCount} Page{item.pageCount > 1 ? 's' : ''}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">
                      {item.templateId}
                    </span>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">
                      {item.downloadCount} Downloads
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] text-slate-400 flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {new Date(item.updatedAt).toLocaleDateString()}
                    </span>
                    <button
                      onClick={() => {
                        onLoadBrochure(item);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-600"
                    >
                      Open in Studio <ExternalLink className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))
            )
          ) : downloads.length === 0 ? (
            <div className="text-center py-12 text-xs text-slate-500">
              <Download className="h-8 w-8 mx-auto mb-2 text-slate-300" />
              No PDF downloads recorded yet.
            </div>
          ) : (
            downloads.map((dl) => (
              <div key={dl.id} className="rounded-xl border border-slate-200 p-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 truncate">{dl.title}</span>
                  <span className="text-[10px] font-semibold uppercase text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                    {dl.format} • {dl.page_count}P
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 truncate">{dl.source_url}</p>
                <div className="text-[10px] text-slate-400">
                  Template: {dl.template_id} • {new Date(dl.downloaded_at).toLocaleString()}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
