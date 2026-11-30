import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Image as ImageIcon,
  Layers,
  Palette,
  Phone,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Redo2,
} from 'lucide-react';
import type {
  BrochureContent,
  BrochureCustomization,
  BrochureSection,
  WebsiteImage,
} from '../types/brochure';
import { getProxiedImageUrl, rewriteSectionApi } from '../services/api';
import {
  COLOR_PALETTE_PRESETS,
  FONT_STYLE_OPTIONS,
  PAGE_FORMAT_OPTIONS,
} from '../data/templates';
import type { PageFormatId } from './BrochureRenderer';

interface BrochureEditorPanelProps {
  brochure: BrochureContent;
  activePage: number;
  pageSize: PageFormatId;
  customization: BrochureCustomization;
  extractedImages: WebsiteImage[];
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onUpdateBrochure: (updated: BrochureContent) => void;
  onUpdateCustomization: (updated: BrochureCustomization) => void;
  onChangePageSize: (size: PageFormatId) => void;
  onRegeneratePageCount: (newCount: 1 | 2 | 3) => void;
  onOpenTemplateGallery: () => void;
  isRegenerating: boolean;
}

export function BrochureEditorPanel({
  brochure,
  activePage,
  pageSize,
  customization,
  extractedImages,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onUpdateBrochure,
  onUpdateCustomization,
  onChangePageSize,
  onRegeneratePageCount,
  onOpenTemplateGallery,
  isRegenerating,
}: BrochureEditorPanelProps) {
  const [tab, setTab] = useState<'content' | 'images' | 'contact' | 'style'>('content');
  const [rewritingId, setRewritingId] = useState<string | null>(null);
  const [customImageUrl, setCustomImageUrl] = useState('');

  const currentPageIndex = Math.max(
    0,
    brochure.pages.findIndex((p) => p.pageNumber === activePage)
  );
  const currentPage = brochure.pages[currentPageIndex] || brochure.pages[0];

  const updatePage = (updater: (page: typeof currentPage) => typeof currentPage) => {
    const nextPages = brochure.pages.map((p, idx) =>
      idx === currentPageIndex ? updater(p) : p
    );
    onUpdateBrochure({ ...brochure, pages: nextPages });
  };

  const updateSection = (sectionId: string, patch: Partial<BrochureSection>) => {
    updatePage((page) => ({
      ...page,
      sections: page.sections.map((s) => (s.id === sectionId ? { ...s, ...patch } : s)),
    }));
  };

  const moveSection = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= currentPage.sections.length) return;
    const copy = [...currentPage.sections];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    updatePage((page) => ({ ...page, sections: copy }));
  };

  const addSection = () => {
    const newSec: BrochureSection = {
      id: `sec-custom-${Date.now()}`,
      title: 'New Information Section',
      body: 'Add concise, factual information relevant to your audience.',
      items: ['Key highlight 1', 'Key highlight 2'],
      type: 'additional',
    };
    updatePage((page) => ({ ...page, sections: [...page.sections, newSec] }));
  };

  const deleteSection = (sectionId: string) => {
    if (currentPage.sections.length <= 1) return;
    updatePage((page) => ({
      ...page,
      sections: page.sections.filter((s) => s.id !== sectionId),
    }));
  };

  const handleRewrite = async (sec: BrochureSection, instruction: string) => {
    setRewritingId(sec.id);
    try {
      const rewritten = await rewriteSectionApi({
        section: sec,
        instruction,
        purpose: brochure.purpose,
      });
      updateSection(sec.id, rewritten);
    } finally {
      setRewritingId(null);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-sm flex flex-col h-full overflow-hidden">
      {/* Studio Header + Undo/Redo + Page Count Switcher */}
      <div className="p-4 border-b border-slate-200 space-y-3 bg-slate-50/70">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Brochure Editing Studio</h2>
          <div className="flex items-center gap-1">
            <button
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo"
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={onRedo}
              disabled={!canRedo}
              title="Redo"
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Page Count & Template Quick Switcher */}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              Page Count
            </label>
            <div className="grid grid-cols-3 rounded-lg border border-slate-200 bg-white p-0.5">
              {([1, 2, 3] as const).map((cnt) => (
                <button
                  key={cnt}
                  disabled={isRegenerating}
                  onClick={() => {
                    if (brochure.pages.length !== cnt) onRegeneratePageCount(cnt);
                  }}
                  className={`rounded-md py-1 text-xs font-semibold transition ${
                    brochure.pages.length === cnt
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {cnt}P
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              Template Design
            </label>
            <button
              onClick={onOpenTemplateGallery}
              className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              <Layers className="h-3.5 w-3.5" /> Switch (27)
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-200/70 p-1">
          {[
            { id: 'content', label: 'Content', icon: Type },
            { id: 'images', label: 'Images', icon: ImageIcon },
            { id: 'contact', label: 'Contact', icon: Phone },
            { id: 'style', label: 'Style', icon: Palette },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as typeof tab)}
                className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-semibold transition ${
                  tab === item.id
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {tab === 'content' && (
          <>
            {/* Brand & Overview Fields */}
            <div className="space-y-2.5 rounded-xl border border-slate-200 p-3 bg-slate-50/50">
              <div className="text-xs font-bold text-slate-700">Title & Brand Identity</div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Main Brochure Title</label>
                <input
                  type="text"
                  value={brochure.brochureTitle || brochure.headline}
                  onChange={(e) =>
                    onUpdateBrochure({
                      ...brochure,
                      brochureTitle: e.target.value,
                      headline: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Main Keyword</label>
                  <input
                    type="text"
                    value={brochure.domainKeyword || brochure.brandName}
                    onChange={(e) =>
                      onUpdateBrochure({ ...brochure, domainKeyword: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Brand Name</label>
                  <input
                    type="text"
                    value={brochure.brandName}
                    onChange={(e) => onUpdateBrochure({ ...brochure, brandName: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Introduction Summary</label>
                <textarea
                  rows={3}
                  value={brochure.introduction}
                  onChange={(e) => onUpdateBrochure({ ...brochure, introduction: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Active Page Heading */}
            <div className="space-y-2 rounded-xl border border-slate-200 p-3">
              <div className="text-xs font-bold text-slate-700">
                Page {currentPage.pageNumber} Heading
              </div>
              <input
                type="text"
                value={currentPage.heading}
                onChange={(e) =>
                  updatePage((p) => ({ ...p, heading: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold focus:border-indigo-500 focus:outline-none"
              />
              <input
                type="text"
                placeholder="Optional page subtitle"
                value={currentPage.subheading || ''}
                onChange={(e) =>
                  updatePage((p) => ({ ...p, subheading: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
              />
            </div>

            {/* Sections on Active Page */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                  Page {currentPage.pageNumber} Sections ({currentPage.sections.length})
                </span>
                <button
                  onClick={addSection}
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Section
                </button>
              </div>

              {currentPage.sections.map((sec, idx) => (
                <div key={sec.id} className="rounded-xl border border-slate-200 p-3 space-y-2 bg-white">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">
                      Section {idx + 1}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleRewrite(sec, 'concise')}
                        disabled={rewritingId === sec.id}
                        title="Make concise"
                        className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 hover:bg-indigo-100 hover:text-indigo-700"
                      >
                        <Sparkles className="h-2.5 w-2.5" />
                        {rewritingId === sec.id ? '...' : 'Polish'}
                      </button>
                      <button
                        onClick={() => moveSection(idx, -1)}
                        disabled={idx === 0}
                        className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                        title="Move up"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => moveSection(idx, 1)}
                        disabled={idx === currentPage.sections.length - 1}
                        className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                        title="Move down"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => deleteSection(sec.id)}
                        disabled={currentPage.sections.length <= 1}
                        className="rounded p-1 text-rose-500 hover:bg-rose-50 disabled:opacity-30"
                        title="Delete section"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  <input
                    type="text"
                    value={sec.title}
                    onChange={(e) => updateSection(sec.id, { title: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold focus:border-indigo-500 focus:outline-none"
                  />
                  <textarea
                    rows={3}
                    value={sec.body}
                    onChange={(e) => updateSection(sec.id, { body: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                  />

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-medium text-slate-500">Bullet Points / Offerings</span>
                      <button
                        onClick={() =>
                          updateSection(sec.id, { items: [...(sec.items || []), 'New item'] })
                        }
                        className="text-[11px] font-semibold text-indigo-600 hover:underline"
                      >
                        + Add Bullet
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {(sec.items || []).map((item, itemIdx) => (
                        <div key={itemIdx} className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={item}
                            onChange={(e) => {
                              const next = [...sec.items];
                              next[itemIdx] = e.target.value;
                              updateSection(sec.id, { items: next });
                            }}
                            className="flex-1 rounded-lg border border-slate-200 px-2 py-1 text-xs focus:border-indigo-500 focus:outline-none"
                          />
                          <button
                            onClick={() =>
                              updateSection(sec.id, {
                                items: sec.items.filter((_, i) => i !== itemIdx),
                              })
                            }
                            className="p-1 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === 'images' && (
          <div className="space-y-4">
            <div>
              <div className="text-xs font-bold text-slate-700 mb-1.5">Hero / Cover Image</div>
              {brochure.heroImage ? (
                <div className="relative rounded-xl overflow-hidden border border-slate-200">
                  <img
                    src={getProxiedImageUrl(brochure.heroImage) || brochure.heroImage}
                    alt="Hero"
                    className="h-32 w-full object-cover"
                  />
                  <button
                    onClick={() => onUpdateBrochure({ ...brochure, heroImage: null })}
                    className="absolute top-2 right-2 rounded-lg bg-slate-900/75 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-600"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">
                  No hero image selected. Pick from extracted images below.
                </div>
              )}
            </div>

            <div>
              <div className="text-xs font-bold text-slate-700 mb-1.5">
                Page {currentPage.pageNumber} Images ({(currentPage.pageImages || []).length})
              </div>
              {(currentPage.pageImages || []).length > 0 ? (
                <div className="grid grid-cols-3 gap-1.5">
                  {(currentPage.pageImages || []).map((url, idx) => (
                    <div key={idx} className="relative rounded-lg overflow-hidden border border-slate-200">
                      <img
                        src={getProxiedImageUrl(url) || url}
                        alt={`Page ${currentPage.pageNumber} image ${idx + 1}`}
                        className="h-14 w-full object-cover"
                      />
                      <button
                        onClick={() =>
                          updatePage((p) => ({
                            ...p,
                            pageImages: (p.pageImages || []).filter((_, i) => i !== idx),
                          }))
                        }
                        className="absolute top-1 right-1 rounded bg-slate-900/75 px-1 text-[9px] text-white hover:bg-rose-600"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-500">Click an extracted image below to add it to Page {currentPage.pageNumber}.</p>
              )}
            </div>

            <div>
              <div className="text-xs font-bold text-slate-700 mb-1.5">Add Custom Image URL</div>
              <div className="flex gap-1.5">
                <input
                  type="url"
                  value={customImageUrl}
                  onChange={(e) => setCustomImageUrl(e.target.value)}
                  placeholder="https://..."
                  className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                />
                <button
                  onClick={() => {
                    if (!customImageUrl.trim()) return;
                    const url = customImageUrl.trim();
                    if (currentPage.pageNumber === 1) {
                      onUpdateBrochure({ ...brochure, heroImage: url });
                    } else {
                      updatePage((p) => ({
                        ...p,
                        pageImages: Array.from(new Set([url, ...(p.pageImages || [])])).slice(0, 4),
                      }));
                    }
                    setCustomImageUrl('');
                  }}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-600"
                >
                  Apply
                </button>
              </div>
            </div>

            <div>
              <div className="text-xs font-bold text-slate-700 mb-2">
                Extracted Website Images ({extractedImages.length})
              </div>
              {extractedImages.length === 0 ? (
                <p className="text-xs text-slate-500">No images were found on the crawled pages.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {extractedImages.map((img, i) => {
                    const isHero = brochure.heroImage === img.url;
                    const onPage = (currentPage.pageImages || []).includes(img.url);
                    return (
                      <div key={i} className="rounded-lg overflow-hidden border border-slate-200 bg-white">
                        <img
                          src={getProxiedImageUrl(img.url) || img.url}
                          alt={img.alt}
                          className="h-20 w-full object-cover"
                        />
                        <div className="p-1.5 flex gap-1">
                          <button
                            onClick={() => onUpdateBrochure({ ...brochure, heroImage: img.url })}
                            className={`flex-1 rounded py-0.5 text-[10px] font-semibold ${
                              isHero ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-indigo-50'
                            }`}
                          >
                            Hero
                          </button>
                          <button
                            onClick={() =>
                              updatePage((p) => ({
                                ...p,
                                pageImages: onPage
                                  ? (p.pageImages || []).filter((u) => u !== img.url)
                                  : [...(p.pageImages || []), img.url].slice(0, 4),
                              }))
                            }
                            className={`flex-1 rounded py-0.5 text-[10px] font-semibold ${
                              onPage ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-emerald-50'
                            }`}
                          >
                            {onPage ? `On P${currentPage.pageNumber}` : `+ Page ${currentPage.pageNumber}`}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'contact' && (
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Website URL (Updates QR Code)
              </label>
              <input
                type="url"
                value={brochure.contact.website}
                onChange={(e) =>
                  onUpdateBrochure({
                    ...brochure,
                    contact: { ...brochure.contact, website: e.target.value },
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Email Address</label>
              <input
                type="email"
                value={brochure.contact.emails[0] || ''}
                onChange={(e) =>
                  onUpdateBrochure({
                    ...brochure,
                    contact: {
                      ...brochure.contact,
                      emails: e.target.value ? [e.target.value] : [],
                    },
                  })
                }
                placeholder="contact@example.com"
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Phone Number</label>
              <input
                type="text"
                value={brochure.contact.phones[0] || ''}
                onChange={(e) =>
                  onUpdateBrochure({
                    ...brochure,
                    contact: {
                      ...brochure.contact,
                      phones: e.target.value ? [e.target.value] : [],
                    },
                  })
                }
                placeholder="+1 (555) 000-0000"
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Address / Location</label>
              <input
                type="text"
                value={brochure.contact.addresses[0] || ''}
                onChange={(e) =>
                  onUpdateBrochure({
                    ...brochure,
                    contact: {
                      ...brochure.contact,
                      addresses: e.target.value ? [e.target.value] : [],
                    },
                  })
                }
                placeholder="Street, City, Country"
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div className="pt-2 border-t border-slate-200 space-y-2">
              <div className="text-xs font-bold text-slate-700">Call To Action</div>
              <input
                type="text"
                value={brochure.callToAction.heading}
                onChange={(e) =>
                  onUpdateBrochure({
                    ...brochure,
                    callToAction: { ...brochure.callToAction, heading: e.target.value },
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold focus:border-indigo-500 focus:outline-none"
              />
              <input
                type="text"
                value={brochure.callToAction.buttonLabel}
                onChange={(e) =>
                  onUpdateBrochure({
                    ...brochure,
                    callToAction: { ...brochure.callToAction, buttonLabel: e.target.value },
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>
        )}

        {tab === 'style' && (
          <div className="space-y-4">
            {/* Curated Color Palettes */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1.5">
                Color Theme Presets ({COLOR_PALETTE_PRESETS.length})
              </label>
              <div className="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-1">
                {COLOR_PALETTE_PRESETS.map((pal) => (
                  <button
                    key={pal.id}
                    onClick={() =>
                      onUpdateCustomization({
                        ...customization,
                        primaryColor: pal.primary,
                        secondaryColor: pal.secondary,
                        accentColor: pal.accent,
                        backgroundColor: pal.background,
                        surfaceColor: pal.surface,
                      })
                    }
                    className="flex items-center gap-2 rounded-lg border border-slate-200 px-2 py-1.5 text-left hover:border-indigo-400 hover:bg-slate-50"
                  >
                    <div className="flex -space-x-1 shrink-0">
                      <span style={{ backgroundColor: pal.primary }} className="h-3.5 w-3.5 rounded-full border border-white" />
                      <span style={{ backgroundColor: pal.accent }} className="h-3.5 w-3.5 rounded-full border border-white" />
                      <span style={{ backgroundColor: pal.background }} className="h-3.5 w-3.5 rounded-full border border-slate-300" />
                    </div>
                    <span className="text-[10.5px] font-medium text-slate-700 truncate">{pal.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Color Pickers */}
            <div className="grid grid-cols-4 gap-2">
              <div>
                <label className="block text-[10.5px] font-medium text-slate-600 mb-1">Primary</label>
                <input
                  type="color"
                  value={customization.primaryColor || '#0f3d5e'}
                  onChange={(e) =>
                    onUpdateCustomization({ ...customization, primaryColor: e.target.value })
                  }
                  className="h-8 w-full cursor-pointer rounded-lg border border-slate-300 p-0.5"
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-medium text-slate-600 mb-1">Accent</label>
                <input
                  type="color"
                  value={customization.accentColor || '#0284c7'}
                  onChange={(e) =>
                    onUpdateCustomization({ ...customization, accentColor: e.target.value })
                  }
                  className="h-8 w-full cursor-pointer rounded-lg border border-slate-300 p-0.5"
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-medium text-slate-600 mb-1">Page Bg</label>
                <input
                  type="color"
                  value={customization.backgroundColor || '#ffffff'}
                  onChange={(e) =>
                    onUpdateCustomization({ ...customization, backgroundColor: e.target.value })
                  }
                  className="h-8 w-full cursor-pointer rounded-lg border border-slate-300 p-0.5"
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-medium text-slate-600 mb-1">Card Bg</label>
                <input
                  type="color"
                  value={customization.surfaceColor || '#f0f9ff'}
                  onChange={(e) =>
                    onUpdateCustomization({ ...customization, surfaceColor: e.target.value })
                  }
                  className="h-8 w-full cursor-pointer rounded-lg border border-slate-300 p-0.5"
                />
              </div>
            </div>

            {/* Card Style / Tint Mode */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Section Card Shading</label>
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-200 p-0.5 bg-slate-50">
                {(['pastel', 'themed', 'clean'] as const).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => onUpdateCustomization({ ...customization, cardTintMode: mode })}
                    className={`rounded-md py-1 text-xs font-semibold capitalize ${
                      (customization.cardTintMode || 'pastel') === mode
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 hover:bg-white'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            {/* Page Format */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Page Format / Size</label>
              <select
                value={pageSize}
                onChange={(e) => onChangePageSize(e.target.value as PageFormatId)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
              >
                {PAGE_FORMAT_OPTIONS.map((fmt) => (
                  <option key={fmt.id} value={fmt.id}>
                    {fmt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Typography */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Heading Font</label>
                <select
                  value={customization.headingFont || ''}
                  onChange={(e) =>
                    onUpdateCustomization({
                      ...customization,
                      headingFont: e.target.value || undefined,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">Template Default</option>
                  {FONT_STYLE_OPTIONS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Body Font</label>
                <select
                  value={customization.bodyFont || ''}
                  onChange={(e) =>
                    onUpdateCustomization({
                      ...customization,
                      bodyFont: e.target.value || undefined,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">Template Default</option>
                  {FONT_STYLE_OPTIONS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-semibold text-slate-600">Font Size Scale</label>
                <span className="text-xs font-bold text-indigo-600">
                  {Math.round((customization.fontScale || 1) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.85}
                max={1.15}
                step={0.05}
                value={customization.fontScale || 1}
                onChange={(e) =>
                  onUpdateCustomization({
                    ...customization,
                    fontScale: Number(e.target.value),
                  })
                }
                className="w-full accent-indigo-600"
              />
            </div>

            <button
              onClick={() => onUpdateCustomization({})}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset Style to Template Defaults
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
