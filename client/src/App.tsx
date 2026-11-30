import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileCheck2,
  Globe,
  History,
  Layers,
  LayoutGrid,
  Loader2,
  LogOut,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { BROCHURE_TEMPLATES, getTemplateSpec } from './data/templates';
import type {
  BrochureContent,
  BrochureCustomization,
  DownloadRecord,
  SavedBrochure,
  User,
  WebsiteAnalysis,
} from './types/brochure';
import {
  analyzeWebsiteApi,
  clearAuthSession,
  deleteBrochureApi,
  exportPdfApi,
  generateBrochureApi,
  getProxiedImageUrl,
  getStoredUser,
  listBrochuresApi,
  listDownloadHistoryApi,
  recommendDesignApi,
  recordDownloadApi,
  saveBrochureApi,
  verifyBrochureApi,
} from './services/api';
import {
  BrochureExportContainer,
  BrochureRenderer,
  type PageFormatId,
  TemplateThumbnail,
} from './components/BrochureRenderer';
import { BrochureEditorPanel } from './components/BrochureEditorPanel';
import { TemplateGalleryModal } from './components/TemplateGalleryModal';
import { AuthModal } from './components/AuthModal';
import { HistoryDrawer } from './components/HistoryDrawer';

const PURPOSES = [
  { id: 'overview', label: 'Organization / Brand Overview', desc: 'Balanced introduction, offerings & contact' },
  { id: 'product-catalog', label: 'Products & Catalog', desc: 'Highlight products, specs & features' },
  { id: 'service-guide', label: 'Services & Solutions', desc: 'Showcase capabilities & client benefits' },
  { id: 'institutional', label: 'Institutional / Academic', desc: 'Programs, facilities, admissions & info' },
  { id: 'event-promo', label: 'Event & Promotional', desc: 'Key highlights, schedule & action CTA' },
];

const QUICK_SAMPLES = [
  { label: 'example.org (.org)', url: 'https://example.org' },
  { label: 'wikipedia.org', url: 'https://en.wikipedia.org/wiki/Wikipedia' },
  { label: 'w3.org', url: 'https://www.w3.org' },
  { label: 'python.org', url: 'https://www.python.org' },
];

function collectDocumentCssText(): string {
  const chunks: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const rules = Array.from(sheet.cssRules || []);
      for (const rule of rules) {
        chunks.push(rule.cssText);
      }
    } catch {
      // Cross-origin stylesheet (e.g., Google Fonts) is loaded directly via <link> in export HTML
    }
  }
  return chunks.join('\n');
}

export default function App() {
  const [step, setStep] = useState<'analyze' | 'configure' | 'studio'>('analyze');
  const [urlInput, setUrlInput] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportProgress, setExportProgress] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [analysis, setAnalysis] = useState<WebsiteAnalysis | null>(null);
  const [purpose, setPurpose] = useState('overview');
  const [pageCount, setPageCount] = useState<1 | 2 | 3>(2);
  const [templateId, setTemplateId] = useState('modern-corporate');
  const [recommendedIds, setRecommendedIds] = useState<string[]>([]);

  const [brochure, setBrochure] = useState<BrochureContent | null>(null);
  const [undoStack, setUndoStack] = useState<BrochureContent[]>([]);
  const [redoStack, setRedoStack] = useState<BrochureContent[]>([]);
  const [customization, setCustomization] = useState<BrochureCustomization>({});
  const [currentSavedId, setCurrentSavedId] = useState<string | undefined>(undefined);

  const [activePage, setActivePage] = useState(1);
  const [showAllPages, setShowAllPages] = useState(false);
  const [zoom, setZoom] = useState(0.68);
  const [pageSize, setPageSize] = useState<PageFormatId>('A4');
  const [verifyReport, setVerifyReport] = useState<{
    verified: boolean;
    score: number;
    issues: string[];
    warnings: string[];
  } | null>(null);

  const [galleryOpen, setGalleryOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [user, setUser] = useState<User | null>(() => getStoredUser());
  const [savedBrochures, setSavedBrochures] = useState<SavedBrochure[]>([]);
  const [downloadHistory, setDownloadHistory] = useState<DownloadRecord[]>([]);

  const exportContainerRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 4000);
  }, []);

  const refreshLibrary = useCallback(async () => {
    const [items, dls] = await Promise.all([listBrochuresApi(), listDownloadHistoryApi()]);
    setSavedBrochures(items);
    setDownloadHistory(dls);
  }, []);

  useEffect(() => {
    refreshLibrary();
  }, [refreshLibrary, user]);

  const handleAnalyze = async (targetOverride?: string) => {
    const target = (targetOverride ?? urlInput).trim();
    if (!target) {
      setErrorMsg('Please enter a public website URL (e.g., https://example.org or company.com).');
      return;
    }
    if (targetOverride) setUrlInput(targetOverride);
    setErrorMsg(null);
    setAnalyzing(true);
    try {
      const result = await analyzeWebsiteApi(target);
      setAnalysis(result);
      // Fetch design recommendations for detected category
      const rec = await recommendDesignApi(result.category.id, purpose).catch(() => null);
      if (rec?.recommended?.length) {
        const ids = rec.recommended.map((r) => r.id);
        setRecommendedIds(ids);
        setTemplateId(ids[0]);
      }
      setStep('configure');
      showToast(`Analyzed ${result.domain} (${result.category.label})`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to analyze website.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleGenerate = async (countOverride?: 1 | 2 | 3) => {
    const targetCount = countOverride ?? pageCount;
    setErrorMsg(null);
    setGenerating(true);
    try {
      let activeAnalysis = analysis;
      if (!activeAnalysis && brochure?.contact?.website) {
        activeAnalysis = await analyzeWebsiteApi(brochure.contact.website);
        setAnalysis(activeAnalysis);
      }
      if (!activeAnalysis) {
        setGenerating(false);
        return;
      }
      const generated = await generateBrochureApi({
        analysis: activeAnalysis,
        purpose,
        pageCount: targetCount,
      });
      setPageCount(targetCount);
      setBrochure(generated);
      setUndoStack([]);
      setRedoStack([]);
      setActivePage(1);
      setShowAllPages(targetCount > 1);
      setVerifyReport(null);
      setCurrentSavedId(undefined);
      setStep('studio');
      showToast(`Generated ${targetCount}-page brochure with ${getTemplateSpec(templateId).name}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate brochure.');
    } finally {
      setGenerating(false);
    }
  };

  const handleUpdateBrochure = (updated: BrochureContent) => {
    if (brochure) {
      setUndoStack((prev) => [...prev.slice(-24), brochure]);
      setRedoStack([]);
    }
    setBrochure(updated);
  };

  const handleUndo = () => {
    if (!brochure || undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, brochure]);
    setBrochure(previous);
  };

  const handleRedo = () => {
    if (!brochure || redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev, brochure]);
    setBrochure(next);
  };

  const handleSaveBrochure = async (): Promise<SavedBrochure | null> => {
    if (!brochure) return null;
    const saved = await saveBrochureApi({
      id: currentSavedId,
      title: brochure.brochureTitle || brochure.brandName || brochure.headline,
      sourceUrl: brochure.contact.website,
      category: brochure.categoryLabel,
      purpose: brochure.purpose,
      pageCount: (brochure.pages.length as 1 | 2 | 3) || pageCount,
      templateId,
      data: brochure,
      customization,
    });
    setCurrentSavedId(saved.id);
    await refreshLibrary();
    showToast('Brochure saved to your library');
    return saved;
  };

  const handleVerify = async () => {
    if (!brochure) return;
    try {
      const res = await verifyBrochureApi({ brochureData: brochure, analysis });
      setVerifyReport(res.report);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification failed.');
    }
  };

  const handleExportPdf = async () => {
    if (!brochure || !exportContainerRef.current) return;
    setErrorMsg(null);
    setExportingPdf(true);
    setExportProgress('Preparing layout & embedded QR code...');

    try {
      let savedId = currentSavedId;
      if (!savedId) {
        const saved = await handleSaveBrochure();
        savedId = saved?.id;
      }

      setExportProgress(`Rendering ${brochure.pages.length}-page ${pageSize} PDF...`);
      const pagesHtml = exportContainerRef.current.innerHTML;
      const cssText = collectDocumentCssText();

      const { blob, exportedPageCount } = await exportPdfApi({
        pagesHtml,
        cssText,
        pageCount: brochure.pages.length as 1 | 2 | 3,
        pageSize,
        fileName: brochure.brandName || 'webbrochure',
      });

      const downloadUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      const safeFile = (brochure.brandName || 'brochure').toLowerCase().replace(/[^a-z0-9]+/g, '-');
      a.download = `${safeFile}-${exportedPageCount}page.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(downloadUrl);

      if (savedId) {
        await recordDownloadApi(savedId, {
          pageCount: exportedPageCount,
          templateId,
          title: brochure.brandName,
          sourceUrl: brochure.contact.website,
        });
        await refreshLibrary();
      }
      showToast(`Downloaded ${exportedPageCount}-page ${pageSize} PDF successfully!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PDF export failed.');
    } finally {
      setExportingPdf(false);
      setExportProgress('');
    }
  };

  const handleLoadSaved = (item: SavedBrochure) => {
    setBrochure(item.data);
    setTemplateId(item.templateId);
    setPageCount(item.pageCount);
    setPurpose(item.purpose);
    setCustomization(item.customization || {});
    setCurrentSavedId(item.id);
    setActivePage(1);
    setShowAllPages(item.pageCount > 1);
    setUndoStack([]);
    setRedoStack([]);
    setStep('studio');
    showToast(`Loaded "${item.title}"`);
  };

  const activeTemplate = getTemplateSpec(templateId);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-15 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setStep('analyze')}
              className="flex items-center gap-2.5 text-left"
            >
              <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-indigo-600 to-emerald-600 flex items-center justify-center text-white font-extrabold text-sm shadow-sm">
                WB
              </div>
              <div>
                <div className="text-sm font-extrabold tracking-tight text-slate-900">
                  WebBrochure Studio
                </div>
                <div className="text-[11px] text-slate-500 hidden sm:block">
                  AI Website-to-Brochure Generator
                </div>
              </div>
            </button>
          </div>

          {/* Step Indicator */}
          <nav className="hidden md:flex items-center gap-2 text-xs font-semibold">
            <button
              onClick={() => setStep('analyze')}
              className={`px-3 py-1.5 rounded-full transition ${
                step === 'analyze' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              1. Analyze URL
            </button>
            <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
            <button
              disabled={!analysis}
              onClick={() => analysis && setStep('configure')}
              className={`px-3 py-1.5 rounded-full transition disabled:opacity-40 ${
                step === 'configure' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              2. Design & Pages
            </button>
            <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
            <button
              disabled={!brochure}
              onClick={() => brochure && setStep('studio')}
              className={`px-3 py-1.5 rounded-full transition disabled:opacity-40 ${
                step === 'studio' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              3. Studio & PDF
            </button>
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setHistoryOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <History className="h-3.5 w-3.5 text-indigo-600" />
              <span className="hidden sm:inline">Library</span>
              <span className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">
                {savedBrochures.length}
              </span>
            </button>

            {user ? (
              <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 pl-2.5 pr-1.5 py-1">
                <UserIcon className="h-3.5 w-3.5 text-indigo-600" />
                <span className="text-xs font-semibold text-slate-800 max-w-[110px] truncate">
                  {user.name}
                </span>
                <button
                  onClick={() => {
                    clearAuthSession();
                    setUser(null);
                    showToast('Signed out');
                  }}
                  title="Sign out"
                  className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-rose-600"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setAuthOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-600"
              >
                <UserIcon className="h-3.5 w-3.5" /> Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Global Alerts */}
      {errorMsg && (
        <div className="max-w-5xl mx-auto w-full px-4 pt-4">
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-start justify-between gap-3 text-sm text-rose-800">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            <button onClick={() => setErrorMsg(null)} className="text-xs font-bold hover:underline">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 text-white px-4 py-2.5 shadow-xl flex items-center gap-2 text-xs font-semibold">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          {toastMsg}
        </div>
      )}

      {/* STEP 1: ANALYZE WEBSITE */}
      {step === 'analyze' && (
        <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-10 sm:py-14 flex flex-col justify-center">
          <div className="text-center max-w-3xl mx-auto mb-8">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200 px-3 py-1 text-xs font-semibold text-indigo-700 mb-4">
              <Sparkles className="h-3.5 w-3.5" /> Supports .com, .org, .edu, .gov, .io, SPAs & Subpages
            </span>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-tight">
              Turn Any Public Website Into a{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-emerald-600">
                Print-Ready Brochure
              </span>
            </h1>
            <p className="mt-3 text-sm sm:text-base text-slate-600">
              Automatically extract factual content, images, offerings, and contacts from companies, colleges, hospitals, nonprofits, restaurants, and e-commerce stores. Choose 1, 2, or 3 pages across 25 custom designs.
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-lg p-5 sm:p-6 max-w-3xl mx-auto w-full">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAnalyze();
              }}
              className="flex flex-col sm:flex-row gap-3"
            >
              <div className="relative flex-1">
                <Globe className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                <input
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="Enter website URL (e.g., https://example.org, mit.edu, company.com/services)"
                  className="w-full rounded-xl border border-slate-300 pl-11 pr-4 py-3 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={analyzing}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-60 shadow-sm shrink-0"
              >
                {analyzing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Analyzing Site...
                  </>
                ) : (
                  <>
                    Analyze Website <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-500">Try a public domain:</span>
              {QUICK_SAMPLES.map((s) => (
                <button
                  key={s.url}
                  type="button"
                  disabled={analyzing}
                  onClick={() => handleAnalyze(s.url)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-700 transition"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-4xl mx-auto w-full">
            {[
              {
                title: '1, 2, or 3 Exact Pages',
                desc: 'Tailored layouts that adapt cleanly to your selected page count and export with zero blank pages.',
              },
              {
                title: '25 Distinct Design Templates',
                desc: 'Unique editorial, corporate, academic, medical, hospitality, luxury, and dark tech layouts.',
              },
              {
                title: 'Factual Grounding + QR Code',
                desc: 'Uses extracted website facts only, with an embedded scannable QR code linking to the source URL.',
              },
            ].map((card) => (
              <div key={card.title} className="rounded-xl border border-slate-200 bg-white p-4">
                <h3 className="text-sm font-bold text-slate-900">{card.title}</h3>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">{card.desc}</p>
              </div>
            ))}
          </div>
        </main>
      )}

      {/* STEP 2: REVIEW & CONFIGURE */}
      {step === 'configure' && analysis && (
        <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 py-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              onClick={() => setStep('analyze')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="h-4 w-4" /> Analyze Another Website
            </button>
            <div className="flex items-center gap-2 text-xs">
              <span className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 font-semibold text-emerald-700">
                Detected Category: {analysis.category.label}
              </span>
              <span className="rounded-full bg-slate-100 px-3 py-1 font-medium text-slate-600">
                {analysis.crawledPages.length} Page{analysis.crawledPages.length > 1 ? 's' : ''} Crawled ({analysis.fetchMethod})
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Extracted Website Summary */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xs">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{analysis.brandName}</h2>
                  <a
                    href={analysis.normalizedUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-indigo-600 hover:underline break-all"
                  >
                    {analysis.normalizedUrl}
                  </a>
                </div>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 rounded-xl p-3 border border-slate-100">
                {analysis.description || analysis.paragraphs[0] || 'No meta description found.'}
              </p>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl border border-slate-200 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Headings Found</div>
                  <div className="text-lg font-extrabold text-slate-900">{analysis.headings.length}</div>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Images Extracted</div>
                  <div className="text-lg font-extrabold text-slate-900">{analysis.images.length}</div>
                </div>
              </div>

              {analysis.images.length > 0 && (
                <div>
                  <div className="text-xs font-bold text-slate-700 mb-2">Extracted Visuals</div>
                  <div className="grid grid-cols-4 gap-2">
                    {analysis.images.slice(0, 4).map((img, i) => (
                      <img
                        key={i}
                        src={getProxiedImageUrl(img.url) || img.url}
                        alt={img.alt}
                        className="h-14 w-full rounded-lg object-cover border border-slate-200"
                      />
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="text-xs font-bold text-slate-700 mb-1.5">Extracted Contact Info</div>
                <div className="text-xs text-slate-600 space-y-1">
                  <div>Emails: {analysis.contact.emails.join(', ') || 'None published'}</div>
                  <div>Phones: {analysis.contact.phones.join(', ') || 'None published'}</div>
                  <div>Address: {analysis.contact.addresses[0] || 'None published'}</div>
                </div>
              </div>
            </div>

            {/* Right: Purpose, Page Count, & Template Picker */}
            <div className="lg:col-span-7 space-y-5">
              {/* Page Count Selection - HIGH PRIORITY */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
                <h3 className="text-sm font-bold text-slate-900 mb-1">1. Select Brochure Page Count</h3>
                <p className="text-xs text-slate-500 mb-3">
                  Your exported PDF will match this exact page count with a structured layout per page.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    {
                      count: 1 as const,
                      title: '1-Page Brochure',
                      desc: 'Complete single-sheet flyer with intro, top offerings, contact & QR.',
                    },
                    {
                      count: 2 as const,
                      title: '2-Page Brochure',
                      desc: 'Page 1 Cover & Overview + Page 2 Offerings, Features & QR CTA.',
                    },
                    {
                      count: 3 as const,
                      title: '3-Page Brochure',
                      desc: 'Page 1 Cover + Page 2 Offerings & Features + Page 3 Details, Audience & QR.',
                    },
                  ].map((opt) => (
                    <button
                      key={opt.count}
                      onClick={() => setPageCount(opt.count)}
                      className={`rounded-xl border p-3.5 text-left transition ${
                        pageCount === opt.count
                          ? 'border-indigo-600 bg-indigo-50/60 ring-2 ring-indigo-600/20'
                          : 'border-slate-200 hover:border-indigo-300'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-bold text-slate-900">{opt.title}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            pageCount === opt.count
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {opt.count}P
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-snug">{opt.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Purpose Selection */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
                <h3 className="text-sm font-bold text-slate-900 mb-3">2. Select Brochure Purpose</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {PURPOSES.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setPurpose(p.id)}
                      className={`rounded-xl border p-3 text-left transition ${
                        purpose === p.id
                          ? 'border-indigo-600 bg-indigo-50/50'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-900">{p.label}</div>
                      <div className="text-[11px] text-slate-500">{p.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Template Selection */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">3. Choose Brochure Design</h3>
                    <p className="text-xs text-slate-500">
                      Selected: <span className="font-semibold text-indigo-600">{activeTemplate.name}</span>
                    </p>
                  </div>
                  <button
                    onClick={() => setGalleryOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                  >
                    <LayoutGrid className="h-3.5 w-3.5" /> Browse All 27 Designs
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {(recommendedIds.length > 0
                    ? recommendedIds.slice(0, 3).map((id) => getTemplateSpec(id))
                    : BROCHURE_TEMPLATES.slice(0, 3)
                  ).map((tpl) => (
                    <button
                      key={tpl.id}
                      onClick={() => setTemplateId(tpl.id)}
                      className={`rounded-xl border p-2 text-left transition ${
                        templateId === tpl.id
                          ? 'border-indigo-600 ring-2 ring-indigo-500/20'
                          : 'border-slate-200 hover:border-indigo-300'
                      }`}
                    >
                      <TemplateThumbnail template={tpl} />
                      <div className="mt-2 text-xs font-bold text-slate-900 truncate">{tpl.name}</div>
                      <div className="text-[10px] text-slate-500">{tpl.category}</div>
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={() => handleGenerate()}
                disabled={generating}
                className="w-full rounded-2xl bg-gradient-to-r from-indigo-600 to-emerald-600 py-3.5 text-sm font-bold text-white shadow-md hover:opacity-95 disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {generating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Generating {pageCount}-Page Brochure...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" /> Generate {pageCount}-Page Brochure
                  </>
                )}
              </button>
            </div>
          </div>
        </main>
      )}

      {/* STEP 3: STUDIO, PREVIEW & PDF EXPORT */}
      {step === 'studio' && brochure && (
        <main className="flex-1 max-w-[1600px] mx-auto w-full px-4 py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Editing Studio */}
          <div className="lg:col-span-4 xl:col-span-4 lg:h-[calc(100vh-88px)] lg:sticky lg:top-[72px]">
            <BrochureEditorPanel
              brochure={brochure}
              activePage={activePage}
              pageSize={pageSize}
              customization={customization}
              extractedImages={analysis?.images || []}
              canUndo={undoStack.length > 0}
              canRedo={redoStack.length > 0}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onUpdateBrochure={handleUpdateBrochure}
              onUpdateCustomization={setCustomization}
              onChangePageSize={setPageSize}
              onRegeneratePageCount={(cnt) => handleGenerate(cnt)}
              onOpenTemplateGallery={() => setGalleryOpen(true)}
              isRegenerating={generating}
            />
          </div>

          {/* Right Preview Canvas & Controls */}
          <div className="lg:col-span-8 xl:col-span-8 flex flex-col gap-3">
            {/* Preview Toolbar */}
            <div className="bg-white border border-slate-200 rounded-2xl px-4 py-2.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
              {/* Page Controls */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  onClick={() => setActivePage((p) => Math.max(1, p - 1))}
                  disabled={showAllPages || activePage <= 1}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                  title="Previous Page"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="text-xs font-bold text-slate-700 px-1.5 text-center">
                  {showAllPages
                    ? `All ${brochure.pages.length} Pages`
                    : `Page ${activePage} of ${brochure.pages.length}`}
                </span>
                <button
                  onClick={() => setActivePage((p) => Math.min(brochure.pages.length, p + 1))}
                  disabled={showAllPages || activePage >= brochure.pages.length}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                  title="Next Page"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>

                {brochure.pages.length > 1 && (
                  <div className="ml-1 flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                    <button
                      onClick={() => setShowAllPages(true)}
                      className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                        showAllPages
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 hover:bg-white'
                      }`}
                    >
                      All ({brochure.pages.length}P)
                    </button>
                    {brochure.pages.map((pg) => (
                      <button
                        key={pg.pageNumber}
                        onClick={() => {
                          setShowAllPages(false);
                          setActivePage(pg.pageNumber);
                        }}
                        className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                          !showAllPages && activePage === pg.pageNumber
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-600 hover:bg-white'
                        }`}
                      >
                        P{pg.pageNumber}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Zoom Controls */}
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.08).toFixed(2))))}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                  title="Zoom out"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="text-xs font-semibold text-slate-600 w-11 text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  onClick={() => setZoom((z) => Math.min(1.15, Number((z + 0.08).toFixed(2))))}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                  title="Zoom in"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleVerify}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> Verify
                </button>
                <button
                  onClick={handleSaveBrochure}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <BookmarkCheck className="h-3.5 w-3.5 text-indigo-600" /> Save
                </button>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(e.target.value as PageFormatId)}
                  className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <option value="A4">A4</option>
                  <option value="Letter">Letter</option>
                  <option value="Legal">Legal</option>
                  <option value="A5">A5</option>
                </select>
                <button
                  onClick={handleExportPdf}
                  disabled={exportingPdf}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60 shadow-xs"
                >
                  {exportingPdf ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {exportProgress || 'Exporting...'}
                    </>
                  ) : (
                    <>
                      <Download className="h-3.5 w-3.5" /> Download PDF ({brochure.pages.length}P)
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Active Design Pill & Verification Banner */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-500">
              <div className="flex items-center gap-2">
                <Layers className="h-3.5 w-3.5 text-indigo-600" />
                <span>
                  Template: <strong className="text-slate-800">{activeTemplate.name}</strong>
                </span>
                <span>•</span>
                <span>
                  Mode: <strong className="text-slate-800">{brochure.generationMode || 'deterministic'}</strong>
                </span>
              </div>
              <button
                onClick={() => setGalleryOpen(true)}
                className="font-semibold text-indigo-600 hover:underline"
              >
                Change Design Template
              </button>
            </div>

            {verifyReport && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs text-emerald-900 flex items-start justify-between gap-3">
                <div className="flex items-start gap-2">
                  <FileCheck2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">
                      Factual Verification Score: {verifyReport.score}/100 ({verifyReport.verified ? 'Passed' : 'Needs Review'})
                    </div>
                    {verifyReport.warnings.length > 0 && (
                      <ul className="mt-1 list-disc list-inside text-amber-800">
                        {verifyReport.warnings.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
                <button onClick={() => setVerifyReport(null)} className="font-semibold hover:underline">
                  Close
                </button>
              </div>
            )}

            {/* Preview Stage */}
            <div className="rounded-2xl bg-slate-200/75 border border-slate-300/70 p-6 overflow-x-auto min-h-[700px] flex justify-center">
              <BrochureRenderer
                brochure={brochure}
                templateId={templateId}
                customization={customization}
                activePage={activePage}
                showAllPages={showAllPages}
                scale={zoom}
                pageSize={pageSize}
              />
            </div>

            {/* Hidden Full-Scale Export Container */}
            <BrochureExportContainer
              brochure={brochure}
              templateId={templateId}
              customization={customization}
              pageSize={pageSize}
              exportRef={exportContainerRef}
            />
          </div>
        </main>
      )}

      {/* Modals & Drawers */}
      <TemplateGalleryModal
        isOpen={galleryOpen}
        onClose={() => setGalleryOpen(false)}
        selectedTemplateId={templateId}
        recommendedIds={recommendedIds}
        brochure={brochure}
        customization={customization}
        onSelectTemplate={(id) => {
          setTemplateId(id);
          showToast(`Switched design to ${getTemplateSpec(id).name}`);
        }}
      />

      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={(u) => {
          setUser(u);
          showToast(`Signed in as ${u.name}`);
        }}
      />

      <HistoryDrawer
        isOpen={historyOpen}
        onClose={() => setHistoryOpen(false)}
        brochures={savedBrochures}
        downloads={downloadHistory}
        onLoadBrochure={handleLoadSaved}
        onDeleteBrochure={async (id) => {
          await deleteBrochureApi(id);
          await refreshLibrary();
          showToast('Deleted brochure');
        }}
      />
    </div>
  );
}
