import { useMemo, useState } from 'react';
import { Check, Eye, Search, Sparkles, X } from 'lucide-react';
import { BROCHURE_TEMPLATES } from '../data/templates';
import type { BrochureContent, BrochureCustomization, BrochureTemplate } from '../types/brochure';
import { BrochureRenderer, TemplateThumbnail } from './BrochureRenderer';

interface TemplateGalleryModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedTemplateId: string;
  recommendedIds?: string[];
  brochure: BrochureContent | null;
  customization?: BrochureCustomization;
  onSelectTemplate: (templateId: string) => void;
}

export function TemplateGalleryModal({
  isOpen,
  onClose,
  selectedTemplateId,
  recommendedIds = [],
  brochure,
  customization,
  onSelectTemplate,
}: TemplateGalleryModalProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [previewTemplate, setPreviewTemplate] = useState<BrochureTemplate | null>(null);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(BROCHURE_TEMPLATES.map((t) => t.category)));
    return ['All', ...unique];
  }, []);

  const filteredTemplates = useMemo(() => {
    return BROCHURE_TEMPLATES.filter((t) => {
      const matchesCat = categoryFilter === 'All' || t.category === categoryFilter;
      const q = search.trim().toLowerCase();
      const matchesQuery =
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [categoryFilter, search]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-6xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Brochure Design Gallery ({BROCHURE_TEMPLATES.length} Templates)
            </h2>
            <p className="text-xs text-slate-500">
              Switch designs freely — all your extracted content, edits, images, and page count are preserved.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close gallery"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Filters */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search templates (e.g., Luxury, Academic, Healthcare, Dark)..."
              className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  categoryFilter === cat
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Body: Grid + Optional Live Preview */}
        <div className="flex-1 overflow-hidden flex">
          <div className="flex-1 overflow-y-auto p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredTemplates.map((tpl) => {
                const isSelected = tpl.id === selectedTemplateId;
                const isRecommended = recommendedIds.includes(tpl.id);
                return (
                  <div
                    key={tpl.id}
                    className={`group rounded-xl border p-3 transition flex flex-col ${
                      isSelected
                        ? 'border-indigo-600 ring-2 ring-indigo-600/20 bg-indigo-50/30'
                        : 'border-slate-200 bg-white hover:border-indigo-300 hover:shadow-md'
                    }`}
                  >
                    <TemplateThumbnail template={tpl} />
                    <div className="mt-3 flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="text-sm font-bold text-slate-900">{tpl.name}</h3>
                          {isRecommended && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                              <Sparkles className="h-2.5 w-2.5" /> Match
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-medium text-indigo-600">{tpl.category}</span>
                      </div>
                      {isSelected && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                          <Check className="h-3 w-3" /> Active
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500 line-clamp-2 flex-1">{tpl.description}</p>
                    <div className="mt-3 flex items-center gap-2">
                      {brochure && (
                        <button
                          onClick={() => setPreviewTemplate(tpl)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" /> Preview
                        </button>
                      )}
                      <button
                        onClick={() => {
                          onSelectTemplate(tpl.id);
                          onClose();
                        }}
                        className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                          isSelected
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-900 text-white hover:bg-indigo-600'
                        }`}
                      >
                        {isSelected ? 'Selected' : 'Use Design'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live Design Preview Drawer */}
          {previewTemplate && brochure && (
            <div className="w-[420px] border-l border-slate-200 bg-slate-100 p-4 flex flex-col overflow-y-auto shrink-0">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">{previewTemplate.name}</h4>
                  <p className="text-[11px] text-slate-500">Live Page 1 Preview</p>
                </div>
                <button
                  onClick={() => setPreviewTemplate(null)}
                  className="rounded p-1 text-slate-500 hover:bg-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex justify-center">
                <BrochureRenderer
                  brochure={brochure}
                  templateId={previewTemplate.id}
                  customization={customization}
                  activePage={1}
                  scale={0.46}
                />
              </div>
              <button
                onClick={() => {
                  onSelectTemplate(previewTemplate.id);
                  onClose();
                }}
                className="mt-4 w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Apply {previewTemplate.name}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
