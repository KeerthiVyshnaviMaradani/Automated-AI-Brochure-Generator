import React from 'react';
import type {
  BrochureContent,
  BrochureCustomization,
  BrochurePage,
  BrochureSection,
  BrochureTemplate,
} from '../types/brochure';
import { getTemplateSpec, PAGE_FORMAT_OPTIONS } from '../data/templates';
import { getProxiedImageUrl } from '../services/api';
import { QrCodeSvg } from './QrCodeSvg';

export type PageFormatId = (typeof PAGE_FORMAT_OPTIONS)[number]['id'];

interface BrochureRendererProps {
  brochure: BrochureContent;
  templateId: string;
  customization?: BrochureCustomization;
  activePage?: number;
  showAllPages?: boolean;
  scale?: number;
  pageSize?: PageFormatId;
  containerRef?: React.RefObject<HTMLDivElement | null>;
}

const PASTEL_ROW_PALETTE = [
  { bg: '#eff6ff', border: '#bfdbfe', badge: '#3b82f6' }, // sky
  { bg: '#ecfdf5', border: '#a7f3d0', badge: '#10b981' }, // mint
  { bg: '#fefce8', border: '#fde68a', badge: '#f59e0b' }, // amber
  { bg: '#fdf2f8', border: '#fbcfe8', badge: '#ec4899' }, // rose
  { bg: '#f5f3ff', border: '#ddd6fe', badge: '#8b5cf6' }, // violet
];

function getPagePxDimensions(pageSize: PageFormatId = 'A4') {
  const spec = PAGE_FORMAT_OPTIONS.find((p) => p.id === pageSize) || PAGE_FORMAT_OPTIONS[0];
  // 96 DPI conversion: 1mm = 3.7795275591 px
  return {
    widthPx: Math.round(spec.widthMm * 3.7795275591),
    heightPx: Math.round(spec.heightMm * 3.7795275591),
    widthMm: spec.widthMm,
    heightMm: spec.heightMm,
  };
}

function isColorDark(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.45;
}

function getEffectiveTheme(template: BrochureTemplate, customization?: BrochureCustomization) {
  const isDarkTemplate =
    template.layoutVariant === 'tech-cyber' || template.layoutVariant === 'obsidian-pro';
  const background = customization?.backgroundColor || template.colors.background;
  const primary = customization?.primaryColor || template.colors.primary;
  const secondary = customization?.secondaryColor || template.colors.secondary;
  const accent = customization?.accentColor || template.colors.accent;
  const headingFont = customization?.headingFont || template.fonts.heading;
  const bodyFont = customization?.bodyFont || template.fonts.body;
  const fontScale = customization?.fontScale || 1;
  const cardTintMode = customization?.cardTintMode || 'pastel';

  const isBgDark = isColorDark(background);
  const text = isBgDark
    ? '#f8fafc'
    : isDarkTemplate && !customization?.backgroundColor
    ? template.colors.text
    : '#0f172a';
  const muted = isBgDark ? '#cbd5e1' : '#475569';
  const surface =
    customization?.surfaceColor ||
    (isBgDark ? 'rgba(255,255,255,0.06)' : template.colors.surface);

  return {
    primary,
    secondary,
    accent,
    background,
    surface,
    text,
    muted,
    isDark: isBgDark,
    headingFont,
    bodyFont,
    fontScale,
    cardTintMode,
  };
}

function splitItemTitleAndBody(item: string): { title: string; body: string } {
  const colonIdx = item.indexOf(':');
  if (colonIdx > 2 && colonIdx < 52) {
    return {
      title: item.slice(0, colonIdx).trim(),
      body: item.slice(colonIdx + 1).trim(),
    };
  }
  const dashIdx = item.indexOf(' — ');
  if (dashIdx > 2 && dashIdx < 52) {
    return {
      title: item.slice(0, dashIdx).trim(),
      body: item.slice(dashIdx + 3).trim(),
    };
  }
  const words = item.split(/\s+/);
  if (words.length <= 6) {
    return { title: item, body: '' };
  }
  return { title: '', body: item };
}

function ImageFrame({
  src,
  alt,
  shape,
  accent,
  className = '',
}: {
  src: string | null | undefined;
  alt: string;
  shape: BrochureTemplate['imageShape'];
  accent: string;
  className?: string;
}) {
  const proxied = getProxiedImageUrl(src);
  if (!proxied) return null;

  const shapeClass =
    shape === 'circle'
      ? 'rounded-full aspect-square object-cover'
      : shape === 'arch'
      ? 'rounded-t-[999px] rounded-b-lg object-cover'
      : shape === 'angled'
      ? 'rounded-xl -rotate-1 object-cover shadow-lg'
      : shape === 'rounded'
      ? 'rounded-xl object-cover'
      : shape === 'panoramic'
      ? 'rounded-none object-cover'
      : 'rounded-sm object-cover';

  return (
    <img
      src={proxied}
      alt={alt}
      crossOrigin="anonymous"
      onError={(e) => {
        (e.currentTarget as HTMLImageElement).style.display = 'none';
      }}
      style={{ borderColor: `${accent}33` }}
      className={`w-full border ${shapeClass} ${className}`}
    />
  );
}

function HighlightHeadline({
  headline,
  primary,
  accent,
  headingFont,
  sizeClass,
}: {
  headline: string;
  primary: string;
  accent: string;
  headingFont: string;
  sizeClass: string;
}) {
  const words = headline.split(/\s+/).filter(Boolean);
  const splitPoint = Math.max(1, Math.floor(words.length / 2));
  const firstPart = words.slice(0, splitPoint).join(' ');
  const secondPart = words.slice(splitPoint).join(' ');

  return (
    <h1
      style={{ fontFamily: `'${headingFont}', sans-serif`, color: primary }}
      className={`${sizeClass} font-extrabold leading-[1.06] tracking-tight`}
    >
      <span>{firstPart} </span>
      {secondPart && <span style={{ color: accent }}>{secondPart}</span>}
    </h1>
  );
}

function MagazineMosaicSingleOrFirstPage({
  brochure,
  page,
  totalPages,
  theme,
}: {
  brochure: BrochureContent;
  page: BrochurePage;
  totalPages: number;
  theme: ReturnType<typeof getEffectiveTheme>;
}) {
  const imgs = page.pageImages?.length
    ? page.pageImages
    : [brochure.heroImage, ...(brochure.galleryImages || [])].filter(Boolean) as string[];
  const heroSrc = getProxiedImageUrl(imgs[0] || brochure.heroImage);
  const cardImg1 = imgs[1] || imgs[0] || null;
  const cardImg2 = imgs[2] || imgs[1] || imgs[0] || null;
  const overviewImg = imgs[3] || imgs[1] || imgs[0] || null;

  const introSec = page.sections[0];
  const overviewSec = page.sections[1] || null;
  const keyPointsSec = page.sections[2] || null;
  const moreInfoSec = page.sections[3] || null;

  const keyPointEntries = (keyPointsSec?.items?.length ? keyPointsSec.items : keyPointsSec?.body ? [keyPointsSec.body] : []).slice(0, 5);
  const moreInfoEntries = (moreInfoSec?.items?.length ? moreInfoSec.items : moreInfoSec?.body ? [moreInfoSec.body] : []).slice(0, 4);
  const pills = (page.highlightPills || []).slice(0, 3);
  const isLastPage = page.pageNumber === totalPages;

  return (
    <div
      style={{
        backgroundColor: theme.background,
        color: theme.text,
        fontFamily: `'${theme.bodyFont}', sans-serif`,
      }}
      className="brochure-export-page relative flex flex-col justify-between overflow-hidden border border-slate-200/80 shadow-xl"
    >
      {/* 1. Atmospheric Blended Top Hero Banner */}
      <div className="relative h-[220px] overflow-hidden border-b border-slate-200/70">
        {heroSrc ? (
          <img
            src={heroSrc}
            alt={brochure.brandName}
            crossOrigin="anonymous"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
        ) : (
          <div
            style={{ background: `linear-gradient(120deg, ${theme.surface}, ${theme.accent}33)` }}
            className="absolute inset-0"
          />
        )}
        <div
          style={{
            background: theme.isDark
              ? 'linear-gradient(90deg, rgba(15,23,42,0.96) 0%, rgba(15,23,42,0.84) 55%, rgba(15,23,42,0.35) 100%)'
              : 'linear-gradient(90deg, rgba(255,255,255,0.96) 0%, rgba(255,255,255,0.86) 52%, rgba(255,255,255,0.3) 100%)',
          }}
          className="absolute inset-0"
        />

        <div className="relative z-10 h-full px-6 py-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                style={{ fontFamily: `'${theme.headingFont}', sans-serif`, color: theme.primary }}
                className="text-sm font-extrabold uppercase tracking-[0.22em]"
              >
                {brochure.domainKeyword || brochure.brandName}
              </span>
              <span
                style={{ backgroundColor: theme.accent, color: '#ffffff' }}
                className="rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider"
              >
                {brochure.categoryLabel}
              </span>
            </div>
            <span className="rounded bg-white/85 px-2 py-0.5 text-[9.5px] font-semibold text-slate-700 backdrop-blur-xs">
              {brochure.contact.website.replace(/^https?:\/\//, '').slice(0, 34)}
            </span>
          </div>

          <div className="grid grid-cols-12 gap-4 items-end">
            <div className="col-span-7">
              <HighlightHeadline
                headline={brochure.brochureTitle || page.heading}
                primary={theme.isDark ? '#ffffff' : theme.primary}
                accent={theme.accent}
                headingFont={theme.headingFont}
                sizeClass="text-[22px]"
              />
              <p
                style={{ color: theme.muted }}
                className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] line-clamp-2"
              >
                {brochure.tagline}
              </p>
            </div>
            <div
              style={{
                backgroundColor: theme.isDark ? 'rgba(15,23,42,0.86)' : 'rgba(255,255,255,0.88)',
                borderColor: `${theme.accent}44`,
              }}
              className="col-span-5 rounded-xl border p-2.5 backdrop-blur-xs shadow-xs"
            >
              <div
                style={{ fontFamily: `'${theme.headingFont}', sans-serif`, color: theme.isDark ? '#fff' : theme.primary }}
                className="text-[11px] font-bold leading-snug mb-1"
              >
                {brochure.brandName}
              </div>
              <p
                style={{ color: theme.muted }}
                className="text-[9.5px] leading-snug line-clamp-4"
              >
                {brochure.introduction}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Three Highlight Pillar Strip */}
      {pills.length > 0 && (
        <div className="grid grid-cols-3 gap-2 px-6 pt-2.5">
          {pills.map((pill, idx) => {
            const pColor = PASTEL_ROW_PALETTE[idx % PASTEL_ROW_PALETTE.length];
            return (
              <div
                key={idx}
                style={{
                  backgroundColor: theme.isDark ? 'rgba(255,255,255,0.06)' : pColor.bg,
                  borderColor: theme.isDark ? 'rgba(255,255,255,0.12)' : pColor.border,
                }}
                className="rounded-lg border px-2.5 py-1.5 text-center"
              >
                <div
                  style={{ color: theme.isDark ? '#fff' : theme.primary }}
                  className="text-[10px] font-extrabold uppercase tracking-wider truncate"
                >
                  {pill.title}
                </div>
                <div style={{ color: theme.muted }} className="text-[9px] leading-tight line-clamp-1 mt-0.5">
                  {pill.subtitle}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 3. Main Multi-Section Magazine Body */}
      <div className="flex-1 px-6 py-2.5 flex flex-col gap-2.5 min-h-0">
        {/* Introduction + 2 Showcase Photo Cards */}
        <div className="grid grid-cols-12 gap-2.5">
          <div
            style={{
              backgroundColor: theme.isDark ? 'rgba(255,255,255,0.05)' : '#fdf2f8',
              borderColor: theme.isDark ? 'rgba(255,255,255,0.12)' : '#fbcfe8',
            }}
            className="col-span-5 rounded-xl border p-3 flex flex-col justify-center"
          >
            <h2
              style={{ fontFamily: `'${theme.headingFont}', sans-serif`, color: theme.isDark ? '#fff' : theme.primary }}
              className="text-sm font-extrabold mb-1"
            >
              {introSec?.title || 'Introduction'}
            </h2>
            <p
              style={{ color: theme.text, fontSize: `${10.3 * theme.fontScale}px` }}
              className="leading-relaxed line-clamp-5"
            >
              {introSec?.body || brochure.introduction}
            </p>
          </div>

          <div className="col-span-7 grid grid-cols-2 gap-2.5">
            {[
              { img: cardImg1, pill: pills[0], fallbackTitle: brochure.brandName },
              { img: cardImg2, pill: pills[1], fallbackTitle: brochure.categoryLabel },
            ].map((card, i) => (
              <div key={i} className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-900 h-[138px]">
                {card.img ? (
                  <img
                    src={getProxiedImageUrl(card.img) || card.img}
                    alt={card.pill?.title || card.fallbackTitle}
                    crossOrigin="anonymous"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                    }}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div
                    style={{ background: `linear-gradient(135deg, ${theme.primary}, ${theme.accent})` }}
                    className="h-full w-full"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-transparent p-2.5 flex flex-col justify-end text-white">
                  <div className="text-[10.5px] font-bold leading-tight truncate">
                    {card.pill?.title || card.fallbackTitle}
                  </div>
                  <div className="text-[8.8px] text-white/85 line-clamp-2 leading-tight mt-0.5">
                    {card.pill?.subtitle || brochure.tagline}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Overview Band with Blended Right Image */}
        <div
          style={{
            backgroundColor: theme.isDark ? 'rgba(255,255,255,0.05)' : '#f0f9ff',
            borderColor: theme.isDark ? 'rgba(255,255,255,0.12)' : '#bae6fd',
          }}
          className="relative rounded-xl border overflow-hidden grid grid-cols-12 min-h-[110px]"
        >
          <div className="col-span-7 p-3 relative z-10">
            <h2
              style={{ fontFamily: `'${theme.headingFont}', sans-serif`, color: theme.isDark ? '#fff' : theme.primary }}
              className="text-sm font-extrabold mb-1"
            >
              {overviewSec?.title || 'Overview'}
            </h2>
            <p
              style={{ color: theme.text, fontSize: `${10.2 * theme.fontScale}px` }}
              className="leading-relaxed line-clamp-4"
            >
              {overviewSec?.body}
            </p>
          </div>
          <div className="col-span-5 relative overflow-hidden">
            {overviewImg ? (
              <img
                src={getProxiedImageUrl(overviewImg) || overviewImg}
                alt="Overview visual"
                crossOrigin="anonymous"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
                className="h-full w-full object-cover"
              />
            ) : (
              <div style={{ backgroundColor: `${theme.accent}22` }} className="h-full w-full" />
            )}
            <div
              style={{
                background: theme.isDark
                  ? 'linear-gradient(90deg, #162033 0%, transparent 45%)'
                  : 'linear-gradient(90deg, #f0f9ff 0%, transparent 45%)',
              }}
              className="absolute inset-0"
            />
          </div>
        </div>

        {/* Two-Column Rich Matter Area: Key Points + More Information */}
        <div className="grid grid-cols-12 gap-3 flex-1 min-h-0">
          {/* Left: Key Points */}
          <div className={`${moreInfoSec ? 'col-span-6' : 'col-span-12'} flex flex-col gap-1.5 min-h-0`}>
            <h3
              style={{ fontFamily: `'${theme.headingFont}', sans-serif`, color: theme.isDark ? '#fff' : theme.primary }}
              className="text-sm font-extrabold"
            >
              {keyPointsSec?.title || 'Key Points'}
            </h3>
            <div className="flex-1 flex flex-col justify-between gap-2 min-h-0">
              {keyPointEntries.map((item, idx) => {
                const { title, body } = splitItemTitleAndBody(item);
                const pal = PASTEL_ROW_PALETTE[idx % PASTEL_ROW_PALETTE.length];
                return (
                  <div
                    key={idx}
                    style={{
                      backgroundColor:
                        theme.cardTintMode === 'clean'
                          ? theme.surface
                          : theme.isDark
                          ? 'rgba(255,255,255,0.05)'
                          : pal.bg,
                      borderColor: theme.isDark ? 'rgba(255,255,255,0.12)' : pal.border,
                    }}
                    className="flex-1 rounded-lg border px-3 py-2 flex flex-col justify-center"
                  >
                    {title && (
                      <div
                        style={{ color: theme.isDark ? '#fff' : theme.primary }}
                        className="text-[10.8px] font-bold leading-tight truncate"
                      >
                        {title}
                      </div>
                    )}
                    {body && (
                      <p style={{ color: theme.muted }} className="text-[9.6px] leading-snug line-clamp-3 mt-0.5">
                        {body}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: More Information / Offerings (only rendered when distinct from Key Points) */}
          {moreInfoSec && (
            <div className="col-span-6 flex flex-col gap-1.5 min-h-0">
              <h3
                style={{ fontFamily: `'${theme.headingFont}', sans-serif`, color: theme.isDark ? '#fff' : theme.primary }}
                className="text-sm font-extrabold"
              >
                {moreInfoSec.title}
              </h3>
              <div className="flex-1 flex flex-col justify-between gap-2 min-h-0">
                {moreInfoEntries.map((item, idx) => {
                  const { title, body } = splitItemTitleAndBody(item);
                  const pal = PASTEL_ROW_PALETTE[(idx + 1) % PASTEL_ROW_PALETTE.length];
                  return (
                    <div
                      key={idx}
                      style={{
                        backgroundColor:
                          theme.cardTintMode === 'clean'
                            ? theme.surface
                            : theme.isDark
                            ? 'rgba(255,255,255,0.05)'
                            : pal.bg,
                        borderColor: theme.isDark ? 'rgba(255,255,255,0.12)' : pal.border,
                      }}
                      className="flex-1 rounded-lg border px-3 py-2 flex flex-col justify-center"
                    >
                      {title && (
                        <div
                          style={{ color: theme.isDark ? '#fff' : theme.primary }}
                          className="text-[10.8px] font-bold leading-tight truncate"
                        >
                          {title}
                        </div>
                      )}
                      {body && (
                        <p style={{ color: theme.muted }} className="text-[9.6px] leading-snug line-clamp-3 mt-0.5">
                          {body}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 4. Atmospheric Bottom Footer Banner with QR & Contact */}
      <footer
        style={{ backgroundColor: theme.primary }}
        className="relative overflow-hidden px-6 py-3 text-white flex items-center justify-between gap-4"
      >
        {heroSrc && (
          <img
            src={heroSrc}
            alt="Footer visual"
            crossOrigin="anonymous"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
            className="absolute inset-0 h-full w-full object-cover opacity-25"
          />
        )}
        <div className="relative z-10 flex-1 min-w-0">
          <div
            style={{ fontFamily: `'${theme.headingFont}', sans-serif` }}
            className="text-sm font-bold italic leading-tight truncate"
          >
            {brochure.callToAction.heading}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[9.5px] text-white/90">
            <span className="font-semibold">{brochure.contact.website}</span>
            {brochure.contact.emails[0] && <span>{brochure.contact.emails[0]}</span>}
            {brochure.contact.phones[0] && <span>{brochure.contact.phones[0]}</span>}
            {brochure.contact.addresses[0] && <span className="truncate max-w-[200px]">{brochure.contact.addresses[0]}</span>}
          </div>
        </div>
        {isLastPage ? (
          <div className="relative z-10 flex items-center gap-2.5 shrink-0">
            <div className="text-right">
              <div className="text-[11px] font-extrabold uppercase tracking-widest">
                {brochure.domainKeyword || brochure.brandName}
              </div>
              <div className="text-[9px] text-white/80">
                Page {page.pageNumber} of {totalPages}
              </div>
            </div>
            <QrCodeSvg url={brochure.contact.website} size={58} className="shadow-md" />
          </div>
        ) : (
          <div className="relative z-10 text-right shrink-0">
            <div className="text-[11px] font-extrabold uppercase tracking-widest">
              {brochure.domainKeyword || brochure.brandName}
            </div>
            <div className="text-[9.5px] text-white/85">
              Page {page.pageNumber} of {totalPages}
            </div>
          </div>
        )}
      </footer>
    </div>
  );
}

function NumberedProspectusSingleOrFirstPage({
  brochure,
  page,
  totalPages,
  theme,
}: {
  brochure: BrochureContent;
  page: BrochurePage;
  totalPages: number;
  theme: ReturnType<typeof getEffectiveTheme>;
}) {
  const imgs = page.pageImages?.length
    ? page.pageImages
    : [brochure.heroImage, ...(brochure.galleryImages || [])].filter(Boolean) as string[];
  const heroSrc = getProxiedImageUrl(imgs[0] || brochure.heroImage);
  const featureImg = imgs[1] || imgs[0] || null;
  const footerImg = imgs[2] || imgs[0] || null;

  const introSec = page.sections[0];
  const overviewSec = page.sections[1] || null;
  const keyPointsSec = page.sections[2] || null;
  const moreInfoSec = page.sections[3] || null;

  const keyPointEntries = (keyPointsSec?.items?.length ? keyPointsSec.items : keyPointsSec?.body ? [keyPointsSec.body] : []).slice(0, 5);
  const bottomEntries = (moreInfoSec?.items?.length ? moreInfoSec.items : moreInfoSec?.body ? [moreInfoSec.body] : []).slice(0, 2);
  const isLastPage = page.pageNumber === totalPages;

  return (
    <div
      style={{
        backgroundColor: theme.background,
        color: theme.text,
        fontFamily: `'${theme.bodyFont}', sans-serif`,
      }}
      className="brochure-export-page relative flex flex-col justify-between overflow-hidden border border-slate-200/80 shadow-xl"
    >
      {/* 1. Split-Fade Hero Banner */}
      <div className="relative h-[230px] overflow-hidden border-b border-slate-200/70">
        {heroSrc ? (
          <img
            src={heroSrc}
            alt={brochure.brandName}
            crossOrigin="anonymous"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
            className="absolute right-0 top-0 h-full w-[64%] object-cover"
          />
        ) : (
          <div
            style={{ background: `linear-gradient(135deg, ${theme.primary}, ${theme.accent})` }}
            className="absolute right-0 top-0 h-full w-[60%] opacity-90"
          />
        )}
        <div
          style={{
            background: theme.isDark
              ? 'linear-gradient(90deg, #0b1120 38%, rgba(11,17,32,0.8) 60%, transparent 100%)'
              : 'linear-gradient(90deg, #ffffff 38%, rgba(255,255,255,0.85) 56%, rgba(255,255,255,0.08) 100%)',
          }}
          className="absolute inset-0"
        />

        <div className="relative z-10 h-full px-7 py-5 flex flex-col justify-between max-w-[60%]">
          <div>
            <span
              style={{ fontFamily: `'${theme.headingFont}', sans-serif`, color: theme.accent }}
              className="text-xs font-extrabold uppercase tracking-[0.22em]"
            >
              {brochure.domainKeyword || brochure.brandName}
            </span>
            <div className="mt-1.5">
              <HighlightHeadline
                headline={brochure.brochureTitle || page.heading}
                primary={theme.isDark ? '#ffffff' : theme.primary}
                accent={theme.accent}
                headingFont={theme.headingFont}
                sizeClass="text-[23px]"
              />
            </div>
            <p
              style={{ color: theme.muted }}
              className="mt-1.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] line-clamp-2"
            >
              {brochure.tagline}
            </p>
          </div>
          <p style={{ color: theme.text }} className="text-[10.2px] leading-snug line-clamp-3">
            {brochure.introduction}
          </p>
        </div>
      </div>

      {/* 2. Asymmetric 2-Column Body */}
      <div className="flex-1 px-6 py-3 flex flex-col gap-3 min-h-0">
        <div className="grid grid-cols-12 gap-3.5 flex-1 min-h-0">
          {/* Left: Numbered Colored Badges Key Points (1-5) */}
          <div className="col-span-5 flex flex-col gap-1.5">
            <h2
              style={{ fontFamily: `'${theme.headingFont}', sans-serif`, color: theme.isDark ? '#fff' : theme.primary }}
              className="text-base font-extrabold"
            >
              {keyPointsSec?.title || 'Key Points'}
            </h2>
            <div className="space-y-2 flex-1">
              {keyPointEntries.map((item, idx) => {
                const { title, body } = splitItemTitleAndBody(item);
                const pal = PASTEL_ROW_PALETTE[idx % PASTEL_ROW_PALETTE.length];
                return (
                  <div
                    key={idx}
                    style={{
                      backgroundColor: theme.isDark ? 'rgba(255,255,255,0.05)' : pal.bg,
                      borderColor: theme.isDark ? 'rgba(255,255,255,0.12)' : pal.border,
                    }}
                    className="rounded-xl border p-2 flex items-start gap-2.5"
                  >
                    <span
                      style={{ backgroundColor: pal.badge }}
                      className="h-6 w-6 shrink-0 rounded-full text-white text-[11px] font-extrabold flex items-center justify-center shadow-xs mt-0.5"
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div
                        style={{ color: theme.isDark ? '#fff' : theme.primary }}
                        className="text-[10.5px] font-bold leading-tight truncate"
                      >
                        {title}
                      </div>
                      {body && (
                        <p style={{ color: theme.muted }} className="text-[9.2px] leading-snug line-clamp-3 mt-0.5">
                          {body}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Introduction + Tall Featured Photo + Overview */}
          <div className="col-span-7 flex flex-col gap-2.5 min-h-0">
            <div className="grid grid-cols-12 gap-2.5 flex-1 min-h-0">
              <div
                style={{
                  backgroundColor: theme.isDark ? 'rgba(255,255,255,0.05)' : '#f8fafc',
                  borderColor: theme.isDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0',
                }}
                className="col-span-6 rounded-xl border p-3 flex flex-col justify-center"
              >
                <h2
                  style={{ fontFamily: `'${theme.headingFont}', sans-serif`, color: theme.isDark ? '#fff' : theme.primary }}
                  className="text-sm font-extrabold mb-1"
                >
                  {introSec?.title || 'Introduction'}
                </h2>
                <p style={{ color: theme.text, fontSize: `${10 * theme.fontScale}px` }} className="leading-relaxed line-clamp-7">
                  {introSec?.body || brochure.introduction}
                </p>
              </div>
              <div className="col-span-6 rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                {featureImg ? (
                  <img
                    src={getProxiedImageUrl(featureImg) || featureImg}
                    alt={brochure.brandName}
                    crossOrigin="anonymous"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                    }}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div
                    style={{ background: `linear-gradient(135deg, ${theme.primary}, ${theme.accent})` }}
                    className="h-full w-full"
                  />
                )}
              </div>
            </div>

            <div
              style={{
                backgroundColor: theme.isDark ? 'rgba(255,255,255,0.05)' : '#f0f9ff',
                borderColor: theme.isDark ? 'rgba(255,255,255,0.12)' : '#bae6fd',
              }}
              className="rounded-xl border p-3"
            >
              <h3
                style={{ fontFamily: `'${theme.headingFont}', sans-serif`, color: theme.isDark ? '#fff' : theme.primary }}
                className="text-sm font-extrabold mb-1"
              >
                {overviewSec?.title || 'Overview'}
              </h3>
              <p style={{ color: theme.text, fontSize: `${10.2 * theme.fontScale}px` }} className="leading-relaxed line-clamp-4">
                {overviewSec?.body}
              </p>
            </div>
          </div>
        </div>

        {/* Bottom 2-Column Deep-Dive Matter Cards */}
        <div className="grid grid-cols-2 gap-3">
          {[0, 1].map((idx) => {
            const rawItem = bottomEntries[idx];
            const parsed = rawItem
              ? splitItemTitleAndBody(rawItem)
              : { title: moreInfoSec?.title || brochure.categoryLabel, body: moreInfoSec?.body || '' };
            const pal = PASTEL_ROW_PALETTE[idx % PASTEL_ROW_PALETTE.length];
            return (
              <div
                key={idx}
                style={{
                  backgroundColor: theme.isDark ? 'rgba(255,255,255,0.05)' : pal.bg,
                  borderColor: theme.isDark ? 'rgba(255,255,255,0.12)' : pal.border,
                }}
                className="rounded-xl border p-3"
              >
                <h4
                  style={{ fontFamily: `'${theme.headingFont}', sans-serif`, color: theme.isDark ? '#fff' : theme.primary }}
                  className="text-xs font-extrabold mb-1 truncate"
                >
                  {parsed.title}
                </h4>
                <p style={{ color: theme.muted }} className="text-[9.8px] leading-relaxed line-clamp-3">
                  {parsed.body || moreInfoSec?.body}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Atmospheric Footer Banner */}
      <footer
        style={{ backgroundColor: theme.primary }}
        className="relative overflow-hidden px-6 py-3 text-white flex items-center justify-between gap-4"
      >
        {footerImg && (
          <img
            src={getProxiedImageUrl(footerImg) || footerImg}
            alt="Footer visual"
            crossOrigin="anonymous"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
            className="absolute inset-0 h-full w-full object-cover opacity-25"
          />
        )}
        <div className="relative z-10 flex-1 min-w-0">
          <div
            style={{ fontFamily: `'${theme.headingFont}', sans-serif` }}
            className="text-sm font-bold italic leading-tight truncate"
          >
            {brochure.callToAction.heading}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 text-[9.5px] text-white/90">
            <span className="font-semibold">{brochure.contact.website}</span>
            {brochure.contact.emails[0] && <span>{brochure.contact.emails[0]}</span>}
            {brochure.contact.phones[0] && <span>{brochure.contact.phones[0]}</span>}
          </div>
        </div>
        {isLastPage ? (
          <div className="relative z-10 flex items-center gap-2.5 shrink-0">
            <div className="text-right">
              <div className="text-[11px] font-extrabold uppercase tracking-widest">
                {brochure.domainKeyword || brochure.brandName}
              </div>
              <div className="text-[9px] text-white/80">
                Page {page.pageNumber} of {totalPages}
              </div>
            </div>
            <QrCodeSvg url={brochure.contact.website} size={58} className="shadow-md" />
          </div>
        ) : (
          <div className="relative z-10 text-right shrink-0">
            <div className="text-[11px] font-extrabold uppercase tracking-widest">
              {brochure.domainKeyword || brochure.brandName}
            </div>
            <div className="text-[9.5px] text-white/85">
              Page {page.pageNumber} of {totalPages}
            </div>
          </div>
        )}
      </footer>
    </div>
  );
}

function SectionCard({
  section,
  template,
  theme,
  index,
  compact,
}: {
  section: BrochureSection;
  template: BrochureTemplate;
  theme: ReturnType<typeof getEffectiveTheme>;
  index: number;
  compact?: boolean;
}) {
  const pal = PASTEL_ROW_PALETTE[index % PASTEL_ROW_PALETTE.length];
  const baseCardStyle: React.CSSProperties = {
    backgroundColor:
      template.cardStyle === 'minimal'
        ? 'transparent'
        : template.cardStyle === 'tinted' || theme.cardTintMode === 'pastel'
        ? theme.isDark
          ? 'rgba(255,255,255,0.06)'
          : pal.bg
        : template.cardStyle === 'dark-glass'
        ? theme.surface
        : theme.isDark
        ? 'rgba(255,255,255,0.04)'
        : '#ffffff',
    borderColor:
      template.cardStyle === 'left-accent'
        ? theme.accent
        : theme.isDark
        ? 'rgba(255,255,255,0.14)'
        : theme.cardTintMode === 'pastel'
        ? pal.border
        : '#e2e8f0',
    color: theme.text,
  };

  const cardClasses =
    template.cardStyle === 'left-accent'
      ? 'flex-1 flex flex-col justify-between border-l-4 pl-3.5 pr-3 py-2.5 rounded-r-lg'
      : template.cardStyle === 'elevated'
      ? 'flex-1 flex flex-col justify-between rounded-xl p-3 shadow-sm border'
      : template.cardStyle === 'minimal'
      ? 'flex-1 flex flex-col justify-between border-t pt-2.5 pb-1'
      : template.cardStyle === 'dark-glass'
      ? 'flex-1 flex flex-col justify-between rounded-xl p-3 border backdrop-blur-sm'
      : 'flex-1 flex flex-col justify-between rounded-xl p-3 border';

  return (
    <div style={baseCardStyle} className={cardClasses}>
      <div className="flex items-center gap-2 mb-1">
        {(template.decorative === 'numbered-badges' ||
          template.decorative === 'pillar-index' ||
          template.decorative === 'index-numbers') && (
          <span
            style={{ backgroundColor: theme.accent, color: '#ffffff' }}
            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold"
          >
            0{index + 1}
          </span>
        )}
        <h3
          style={{
            fontFamily: `'${theme.headingFont}', sans-serif`,
            color: theme.isDark ? '#ffffff' : theme.primary,
            fontSize: `${(compact ? 12.5 : 14) * theme.fontScale}px`,
          }}
          className="font-bold leading-snug"
        >
          {section.title}
        </h3>
      </div>
      {section.body && (
        <p
          style={{
            color: theme.muted,
            fontFamily: `'${theme.bodyFont}', sans-serif`,
            fontSize: `${(compact ? 10.2 : 11.2) * theme.fontScale}px`,
          }}
          className="leading-relaxed"
        >
          {section.body}
        </p>
      )}
      {section.items && section.items.length > 0 && (
        <div
          className={`mt-2 flex-1 ${
            section.items.length >= 2 && !compact ? 'grid grid-cols-2 gap-2 auto-rows-fr' : 'flex flex-col gap-2'
          }`}
        >
          {section.items.slice(0, compact ? 4 : 6).map((item, idx) => {
            const { title, body } = splitItemTitleAndBody(item);
            const subPal = PASTEL_ROW_PALETTE[(idx + index) % PASTEL_ROW_PALETTE.length];
            return (
              <div
                key={idx}
                style={{
                  backgroundColor: theme.isDark ? 'rgba(255,255,255,0.05)' : '#ffffff',
                  borderColor: theme.isDark ? 'rgba(255,255,255,0.14)' : subPal.border,
                }}
                className="flex-1 rounded-lg border px-2.5 py-2 flex flex-col justify-center"
              >
                {title ? (
                  <>
                    <div
                      style={{
                        color: theme.isDark ? '#fff' : theme.primary,
                        fontFamily: `'${theme.headingFont}', sans-serif`,
                        fontSize: `${(compact ? 10 : 10.8) * theme.fontScale}px`,
                      }}
                      className="font-bold leading-tight truncate"
                    >
                      {title}
                    </div>
                    {body && (
                      <p
                        style={{
                          color: theme.muted,
                          fontFamily: `'${theme.bodyFont}', sans-serif`,
                          fontSize: `${(compact ? 9.3 : 9.8) * theme.fontScale}px`,
                        }}
                        className="mt-0.5 leading-snug line-clamp-3"
                      >
                        {body}
                      </p>
                    )}
                  </>
                ) : (
                  <p
                    style={{
                      color: theme.text,
                      fontFamily: `'${theme.bodyFont}', sans-serif`,
                      fontSize: `${(compact ? 9.6 : 10.2) * theme.fontScale}px`,
                    }}
                    className="leading-snug line-clamp-3"
                  >
                    {body}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ContactQrBlock({
  brochure,
  theme,
  compact = false,
}: {
  brochure: BrochureContent;
  theme: ReturnType<typeof getEffectiveTheme>;
  compact?: boolean;
}) {
  const { contact, callToAction } = brochure;
  return (
    <div
      style={{
        backgroundColor: theme.isDark ? 'rgba(255,255,255,0.06)' : theme.surface,
        borderColor: theme.isDark ? 'rgba(255,255,255,0.15)' : `${theme.primary}26`,
      }}
      className={`mt-auto rounded-xl border ${compact ? 'p-2.5' : 'p-3.5'} flex items-center justify-between gap-4`}
    >
      <div className="min-w-0 flex-1">
        <div
          style={{ color: theme.accent }}
          className="text-[9.5px] font-bold uppercase tracking-wider mb-0.5"
        >
          {callToAction.buttonLabel || 'Connect With Us'}
        </div>
        <h4
          style={{
            fontFamily: `'${theme.headingFont}', sans-serif`,
            color: theme.isDark ? '#ffffff' : theme.primary,
          }}
          className={`${compact ? 'text-xs' : 'text-sm'} font-bold mb-1`}
        >
          {callToAction.heading}
        </h4>
        <div style={{ color: theme.muted }} className="space-y-0.5 text-[10px] leading-snug">
          <a
            href={contact.website}
            target="_blank"
            rel="noopener noreferrer"
            className="block truncate font-semibold hover:underline"
            style={{ color: theme.text }}
          >
            {contact.website}
          </a>
          {contact.emails.length > 0 && <p className="truncate">Email: {contact.emails[0]}</p>}
          {contact.phones.length > 0 && <p className="truncate">Phone: {contact.phones[0]}</p>}
          {contact.addresses.length > 0 && <p className="truncate">Location: {contact.addresses[0]}</p>}
        </div>
      </div>

      <div className="flex flex-col items-center shrink-0">
        <QrCodeSvg
          url={contact.website}
          size={compact ? 64 : 78}
          className="shadow-sm border border-slate-200"
        />
        <span style={{ color: theme.muted }} className="mt-1 text-[8.5px] font-medium">
          Scan to visit
        </span>
      </div>
    </div>
  );
}

function CoverHeader({
  brochure,
  page,
  template,
  theme,
  compact,
}: {
  brochure: BrochureContent;
  page: BrochurePage;
  template: BrochureTemplate;
  theme: ReturnType<typeof getEffectiveTheme>;
  compact: boolean;
}) {
  const variant = template.layoutVariant;
  const heroSrc = page.pageImages?.[0] || brochure.heroImage;
  const displayHeadline = brochure.brochureTitle || page.heading;

  if (variant === 'diagonal-bold') {
    return (
      <div className="relative overflow-hidden rounded-2xl mb-3" style={{ backgroundColor: theme.primary }}>
        <div
          style={{ backgroundColor: theme.accent, clipPath: 'polygon(65% 0, 100% 0, 100% 100%, 48% 100%)' }}
          className="absolute inset-0 opacity-90"
        />
        <div className={`relative z-10 grid grid-cols-12 gap-4 items-center ${compact ? 'p-4' : 'p-5'}`}>
          <div className={heroSrc ? 'col-span-7 text-white' : 'col-span-12 text-white'}>
            <span className="inline-block rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider mb-1.5">
              {brochure.domainKeyword || brochure.brandName} • {brochure.categoryLabel}
            </span>
            <h1
              style={{ fontFamily: `'${theme.headingFont}', sans-serif` }}
              className={`${compact ? 'text-lg' : 'text-xl'} font-extrabold leading-tight`}
            >
              {displayHeadline}
            </h1>
            <p className="mt-1 text-[11px] text-white/90 line-clamp-2">{brochure.introduction}</p>
          </div>
          {heroSrc && (
            <div className="col-span-5">
              <ImageFrame src={heroSrc} alt={brochure.brandName} shape="angled" accent="#ffffff" className="h-28" />
            </div>
          )}
        </div>
      </div>
    );
  }

  if (variant === 'architectural-gallery' || variant === 'postcard-horizon') {
    return (
      <div className="mb-3">
        {heroSrc ? (
          <div className="relative rounded-xl overflow-hidden mb-2.5">
            <ImageFrame src={heroSrc} alt={brochure.brandName} shape="panoramic" accent={theme.accent} className={compact ? 'h-32' : 'h-42'} />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex flex-col justify-end p-4 text-white">
              <span
                style={{ backgroundColor: theme.accent }}
                className="self-start rounded px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-widest mb-1"
              >
                {brochure.domainKeyword || brochure.brandName} • {brochure.categoryLabel}
              </span>
              <h1 style={{ fontFamily: `'${theme.headingFont}', sans-serif` }} className="text-xl font-bold leading-tight">
                {displayHeadline}
              </h1>
            </div>
          </div>
        ) : (
          <div style={{ backgroundColor: theme.primary }} className="rounded-xl p-4 text-white mb-2.5">
            <span className="text-[10px] uppercase tracking-widest opacity-80">{brochure.categoryLabel}</span>
            <h1 style={{ fontFamily: `'${theme.headingFont}', sans-serif` }} className="text-xl font-bold mt-1">
              {displayHeadline}
            </h1>
          </div>
        )}
        <p style={{ color: theme.muted }} className="text-[11px] leading-relaxed line-clamp-2">
          {brochure.introduction}
        </p>
      </div>
    );
  }

  if (
    variant === 'swiss-minimal' ||
    variant === 'editorial-broadsheet' ||
    variant === 'magazine-spread' ||
    variant === 'studio-showcase'
  ) {
    return (
      <div className="mb-3">
        <div
          style={{ borderColor: theme.isDark ? 'rgba(255,255,255,0.2)' : theme.primary }}
          className="flex items-center justify-between border-b-2 pb-1.5 mb-2.5"
        >
          <span
            style={{ color: theme.primary, fontFamily: `'${theme.headingFont}', sans-serif` }}
            className="text-xs font-extrabold uppercase tracking-[0.2em]"
          >
            {brochure.domainKeyword || brochure.brandName}
          </span>
          <span
            style={{ backgroundColor: theme.accent, color: '#ffffff' }}
            className="rounded-sm px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider"
          >
            {brochure.categoryLabel}
          </span>
        </div>
        <h1
          style={{ fontFamily: `'${theme.headingFont}', sans-serif`, color: theme.text }}
          className={`${compact ? 'text-xl' : 'text-2xl'} font-bold leading-tight mb-1.5`}
        >
          {displayHeadline}
        </h1>
        <p style={{ color: theme.muted }} className="text-[11px] leading-relaxed mb-2.5 line-clamp-2">
          {brochure.introduction}
        </p>
        {heroSrc && (
          <ImageFrame
            src={heroSrc}
            alt={brochure.brandName}
            shape={template.imageShape}
            accent={theme.accent}
            className={compact ? 'h-24' : 'h-34'}
          />
        )}
      </div>
    );
  }

  if (variant === 'culinary-menu' || variant === 'arch-botanical' || variant === 'luxury-frame') {
    return (
      <div className="text-center mb-3">
        <span
          style={{ color: theme.accent }}
          className="inline-block text-[10px] font-bold uppercase tracking-[0.25em] mb-1"
        >
          {brochure.domainKeyword || brochure.brandName} • {brochure.categoryLabel}
        </span>
        <h1
          style={{ fontFamily: `'${theme.headingFont}', sans-serif`, color: theme.primary }}
          className={`${compact ? 'text-lg' : 'text-xl'} font-bold leading-tight px-4`}
        >
          {displayHeadline}
        </h1>
        <div style={{ backgroundColor: theme.accent }} className="mx-auto my-2 h-0.5 w-16 rounded-full" />
        <p style={{ color: theme.muted }} className="text-[11px] leading-relaxed max-w-xl mx-auto mb-2.5 line-clamp-2">
          {brochure.introduction}
        </p>
        {heroSrc && (
          <div className="mx-auto max-w-md">
            <ImageFrame
              src={heroSrc}
              alt={brochure.brandName}
              shape={template.imageShape}
              accent={theme.accent}
              className={compact ? 'h-24' : 'h-32'}
            />
          </div>
        )}
      </div>
    );
  }

  if (variant === 'mesh-glass' || variant === 'tech-cyber' || variant === 'obsidian-pro' || variant === 'bauhaus-blocks') {
    const headerBg =
      variant === 'mesh-glass'
        ? `linear-gradient(135deg, ${theme.primary}, ${theme.secondary}, ${theme.accent})`
        : variant === 'bauhaus-blocks'
        ? theme.primary
        : theme.surface;

    return (
      <div
        style={{
          background: headerBg,
          borderColor: variant === 'tech-cyber' ? theme.accent : 'transparent',
        }}
        className={`rounded-2xl ${compact ? 'p-4' : 'p-5'} mb-3 ${variant === 'tech-cyber' ? 'border' : ''} text-white`}
      >
        <div className="flex items-center justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span
                style={{ backgroundColor: theme.accent, color: '#0f172a' }}
                className="rounded px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider"
              >
                {brochure.domainKeyword || brochure.brandName}
              </span>
              <span className="text-[10px] opacity-80">{brochure.categoryLabel}</span>
            </div>
            <h1
              style={{ fontFamily: `'${theme.headingFont}', sans-serif` }}
              className={`${compact ? 'text-lg' : 'text-xl'} font-bold leading-tight`}
            >
              {displayHeadline}
            </h1>
            <p className="mt-1 text-[11px] opacity-90 leading-relaxed line-clamp-2">
              {brochure.introduction}
            </p>
          </div>
          {heroSrc && (
            <div className={template.imageShape === 'circle' ? 'w-24 shrink-0' : 'w-40 shrink-0'}>
              <ImageFrame
                src={heroSrc}
                alt={brochure.brandName}
                shape={template.imageShape}
                accent={theme.accent}
                className={template.imageShape === 'circle' ? 'h-24 w-24' : compact ? 'h-22' : 'h-28'}
              />
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      style={{ backgroundColor: theme.primary }}
      className={`rounded-2xl ${compact ? 'p-4' : 'p-5'} mb-3 text-white relative overflow-hidden`}
    >
      <div style={{ backgroundColor: theme.accent }} className="absolute left-0 top-0 bottom-0 w-1.5" />
      <div className="grid grid-cols-12 gap-4 items-center pl-2">
        <div className={heroSrc ? 'col-span-7' : 'col-span-12'}>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-widest opacity-85">
              {brochure.domainKeyword || brochure.brandName}
            </span>
            <span
              style={{ backgroundColor: theme.accent }}
              className="rounded-full px-2 py-0.5 text-[9px] font-bold text-white"
            >
              {brochure.categoryLabel}
            </span>
          </div>
          <h1
            style={{ fontFamily: `'${theme.headingFont}', sans-serif` }}
            className={`${compact ? 'text-lg' : 'text-xl'} font-extrabold leading-tight`}
          >
            {displayHeadline}
          </h1>
          <p className="mt-1 text-[11px] text-white/90 leading-relaxed line-clamp-3">
            {brochure.introduction}
          </p>
        </div>
        {heroSrc && (
          <div className="col-span-5">
            <ImageFrame
              src={heroSrc}
              alt={brochure.brandName}
              shape={template.imageShape}
              accent="#ffffff"
              className={compact ? 'h-24' : 'h-32'}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function SinglePageView({
  brochure,
  page,
  totalPages,
  template,
  theme,
}: {
  brochure: BrochureContent;
  page: BrochurePage;
  totalPages: number;
  template: BrochureTemplate;
  theme: ReturnType<typeof getEffectiveTheme>;
}) {
  // Use dedicated high-density magazine layouts for Page 1 of the two signature templates
  if (page.pageNumber === 1 && template.layoutVariant === 'magazine-mosaic') {
    return (
      <MagazineMosaicSingleOrFirstPage
        brochure={brochure}
        page={page}
        totalPages={totalPages}
        theme={theme}
      />
    );
  }
  if (page.pageNumber === 1 && template.layoutVariant === 'numbered-prospectus') {
    return (
      <NumberedProspectusSingleOrFirstPage
        brochure={brochure}
        page={page}
        totalPages={totalPages}
        theme={theme}
      />
    );
  }

  const isFirstPage = page.pageNumber === 1;
  const isLastPage = page.pageNumber === totalPages;
  const isOnePage = totalPages === 1;
  const hasSidebar = template.layoutVariant === 'sidebar-rail';
  const hasGoldFrame = template.layoutVariant === 'luxury-frame';

  const pageShellStyle: React.CSSProperties = {
    backgroundColor: theme.background,
    color: theme.text,
    fontFamily: `'${theme.bodyFont}', sans-serif`,
  };

  // Resolve images for this page (ensuring Page 2 & Page 3 display real website images!)
  const pageImgs = (
    page.pageImages && page.pageImages.length > 0
      ? page.pageImages
      : !isFirstPage
      ? [...(brochure.galleryImages || []), brochure.heroImage].filter(Boolean)
      : brochure.galleryImages || []
  ) as string[];

  const pills = (page.highlightPills || []).slice(0, 3);

  return (
    <div
      style={pageShellStyle}
      className="brochure-export-page relative flex flex-col justify-between shadow-xl border border-slate-200/80 overflow-hidden"
    >
      {hasGoldFrame && (
        <div
          style={{ borderColor: theme.accent }}
          className="pointer-events-none absolute inset-3 border-2 opacity-60 rounded-sm"
        />
      )}

      {hasSidebar ? (
        <div className="flex flex-1 min-h-0">
          <aside
            style={{ backgroundColor: theme.primary }}
            className="w-44 shrink-0 p-5 text-white flex flex-col justify-between"
          >
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest opacity-80 mb-1">
                {brochure.categoryLabel}
              </div>
              <div
                style={{ fontFamily: `'${theme.headingFont}', sans-serif` }}
                className="text-lg font-extrabold leading-snug mb-3"
              >
                {brochure.domainKeyword || brochure.brandName}
              </div>
              <div style={{ backgroundColor: theme.accent }} className="h-1 w-10 rounded-full mb-4" />
              <p className="text-[11px] text-white/85 leading-relaxed">{brochure.tagline}</p>
            </div>
            <div className="text-[10px] text-white/80 space-y-1">
              <div className="font-semibold text-white">Website</div>
              <div className="break-all">{brochure.contact.website}</div>
              {brochure.contact.emails[0] && <div className="break-all">{brochure.contact.emails[0]}</div>}
              {brochure.contact.phones[0] && <div>{brochure.contact.phones[0]}</div>}
            </div>
          </aside>

          <div className="flex-1 p-6 flex flex-col justify-between min-w-0">
            <div className="flex-1 flex flex-col gap-2.5 min-h-0">
              {isFirstPage ? (
                <CoverHeader brochure={brochure} page={page} template={template} theme={theme} compact={isOnePage} />
              ) : (
                <div className="border-b pb-2 mb-1" style={{ borderColor: `${theme.primary}25` }}>
                  <span style={{ color: theme.accent }} className="text-[10px] font-bold uppercase tracking-widest">
                    {brochure.domainKeyword || brochure.brandName}
                  </span>
                  <h2
                    style={{ fontFamily: `'${theme.headingFont}', sans-serif`, color: theme.primary }}
                    className="text-xl font-bold"
                  >
                    {page.heading}
                  </h2>
                </div>
              )}

              {!isFirstPage && pageImgs.length > 0 && (
                <div className="grid grid-cols-2 gap-2.5">
                  {pageImgs.slice(0, 2).map((imgUrl, idx) => (
                    <ImageFrame
                      key={idx}
                      src={imgUrl}
                      alt={`${brochure.brandName} page ${page.pageNumber} visual ${idx + 1}`}
                      shape={template.imageShape === 'circle' ? 'rounded' : template.imageShape}
                      accent={theme.accent}
                      className="h-24"
                    />
                  ))}
                </div>
              )}

              <div className="space-y-2">
                {page.sections.map((sec, idx) => (
                  <SectionCard key={sec.id} section={sec} template={template} theme={theme} index={idx} compact={isOnePage} />
                ))}
              </div>
            </div>

            {isLastPage && <ContactQrBlock brochure={brochure} theme={theme} compact={isOnePage} />}
          </div>
        </div>
      ) : (
        <div className={`flex-1 flex flex-col justify-between ${hasGoldFrame ? 'p-8' : 'p-6'} min-h-0`}>
          <div className="flex-1 flex flex-col min-h-0">
            {isFirstPage ? (
              <>
                <CoverHeader brochure={brochure} page={page} template={template} theme={theme} compact={isOnePage} />
                {pills.length > 0 && (
                  <div className="grid grid-cols-3 gap-2 mb-2.5">
                    {pills.map((pill, idx) => {
                      const pal = PASTEL_ROW_PALETTE[idx % PASTEL_ROW_PALETTE.length];
                      return (
                        <div
                          key={idx}
                          style={{
                            backgroundColor: theme.isDark ? 'rgba(255,255,255,0.06)' : pal.bg,
                            borderColor: theme.isDark ? 'rgba(255,255,255,0.12)' : pal.border,
                          }}
                          className="rounded-lg border px-2.5 py-1.5"
                        >
                          <div style={{ color: theme.isDark ? '#fff' : theme.primary }} className="text-[10px] font-bold truncate">
                            {pill.title}
                          </div>
                          <div style={{ color: theme.muted }} className="text-[9px] truncate">
                            {pill.subtitle}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            ) : page.pageNumber === 2 ? (
              /* DISTINCT PAGE 2 DESIGN: Accent Banner + Gallery + Structured Offerings Spread */
              <>
                <div
                  style={{
                    background: `linear-gradient(120deg, ${theme.primary}, ${theme.secondary})`,
                  }}
                  className="rounded-2xl p-4 mb-3 text-white flex items-center justify-between gap-4 relative overflow-hidden"
                >
                  <div style={{ backgroundColor: theme.accent }} className="absolute right-0 top-0 bottom-0 w-2" />
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      style={{ backgroundColor: theme.accent }}
                      className="h-10 w-10 shrink-0 rounded-xl flex items-center justify-center font-extrabold text-sm text-white shadow-xs"
                    >
                      02
                    </div>
                    <div className="min-w-0">
                      <span className="text-[9.5px] font-bold uppercase tracking-[0.2em] text-white/80 block">
                        {brochure.domainKeyword || brochure.brandName} • {brochure.categoryLabel}
                      </span>
                      <h2
                        style={{ fontFamily: `'${theme.headingFont}', sans-serif` }}
                        className="text-xl font-extrabold leading-tight truncate"
                      >
                        {page.heading}
                      </h2>
                    </div>
                  </div>
                  {page.subheading && (
                    <span className="rounded-full bg-white/15 px-3 py-1 text-[10px] font-semibold text-white/95 shrink-0 max-w-[200px] truncate">
                      {page.subheading}
                    </span>
                  )}
                </div>

                {pageImgs.length > 0 && (
                  <div
                    className={`grid ${
                      pageImgs.length === 1 ? 'grid-cols-1' : pageImgs.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
                    } gap-2.5 mb-3`}
                  >
                    {pageImgs.slice(0, 3).map((imgUrl, idx) => (
                      <ImageFrame
                        key={idx}
                        src={imgUrl}
                        alt={`${brochure.brandName} visual ${idx + 1}`}
                        shape={template.imageShape === 'circle' ? 'rounded' : template.imageShape}
                        accent={theme.accent}
                        className="h-34"
                      />
                    ))}
                  </div>
                )}
              </>
            ) : (
              /* DISTINCT PAGE 3 DESIGN: Split Photo + Closing Prospectus & Connect Header */
              <div
                style={{
                  backgroundColor: theme.isDark ? 'rgba(255,255,255,0.05)' : theme.surface,
                  borderColor: theme.isDark ? 'rgba(255,255,255,0.14)' : `${theme.accent}44`,
                }}
                className="rounded-2xl border p-3.5 mb-3 grid grid-cols-12 gap-3.5 items-center"
              >
                {pageImgs[0] && (
                  <div className="col-span-5">
                    <ImageFrame
                      src={pageImgs[0]}
                      alt={`${brochure.brandName} showcase`}
                      shape={template.imageShape === 'circle' ? 'rounded' : template.imageShape}
                      accent={theme.accent}
                      className="h-32"
                    />
                  </div>
                )}
                <div className={pageImgs[0] ? 'col-span-7' : 'col-span-12'}>
                  <div className="flex items-center gap-2 mb-1">
                    <span
                      style={{ backgroundColor: theme.accent }}
                      className="rounded-md px-2 py-0.5 text-[9.5px] font-extrabold text-white"
                    >
                      03 • CLOSING OVERVIEW
                    </span>
                    <span style={{ color: theme.muted }} className="text-[10px] font-semibold">
                      {brochure.domainKeyword || brochure.brandName}
                    </span>
                  </div>
                  <h2
                    style={{ fontFamily: `'${theme.headingFont}', sans-serif`, color: theme.isDark ? '#fff' : theme.primary }}
                    className="text-xl font-extrabold leading-tight mb-1"
                  >
                    {page.heading}
                  </h2>
                  <p style={{ color: theme.muted }} className="text-[10.5px] leading-relaxed line-clamp-3">
                    {brochure.callToAction.description}
                  </p>
                </div>
              </div>
            )}

            {/* Page 3 extra secondary visuals strip */}
            {page.pageNumber === 3 && pageImgs.length > 1 && (
              <div className="grid grid-cols-2 gap-2.5 mb-3">
                {pageImgs.slice(1, 3).map((imgUrl, idx) => (
                  <ImageFrame
                    key={idx}
                    src={imgUrl}
                    alt={`${brochure.brandName} feature ${idx + 1}`}
                    shape={template.imageShape === 'circle' ? 'rounded' : template.imageShape}
                    accent={theme.accent}
                    className="h-28"
                  />
                ))}
              </div>
            )}

            {/* Multi-Section Grid */}
            <div
              className={`flex-1 min-h-0 mb-2.5 ${
                (isOnePage && page.sections.length >= 4) || (page.pageNumber === 3 && page.sections.length >= 2)
                  ? 'grid grid-cols-2 gap-3 items-stretch'
                  : 'flex flex-col justify-between gap-2.5'
              }`}
            >
              {page.sections.map((sec, idx) => (
                <SectionCard
                  key={sec.id}
                  section={sec}
                  template={template}
                  theme={theme}
                  index={idx}
                  compact={isOnePage || page.pageNumber === 3}
                />
              ))}
            </div>
          </div>

          {!isLastPage && page.pageNumber === 2 && (
            <div
              style={{
                backgroundColor: theme.isDark ? 'rgba(255,255,255,0.06)' : theme.surface,
                borderColor: theme.isDark ? 'rgba(255,255,255,0.14)' : `${theme.accent}33`,
              }}
              className="rounded-xl border px-4 py-2.5 flex items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <div style={{ color: theme.accent }} className="text-[9.5px] font-bold uppercase tracking-wider">
                  {brochure.domainKeyword || brochure.brandName} • Next Spread
                </div>
                <div style={{ color: theme.text }} className="text-[11px] font-semibold truncate">
                  {brochure.callToAction.description}
                </div>
              </div>
              <span
                style={{ backgroundColor: theme.primary }}
                className="rounded-lg px-3 py-1 text-[10px] font-bold text-white shrink-0"
              >
                Page 3: Resources & QR →
              </span>
            </div>
          )}

          {isLastPage && <ContactQrBlock brochure={brochure} theme={theme} compact={isOnePage} />}
        </div>
      )}

      <footer
        style={{
          borderColor: theme.isDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0',
          color: theme.muted,
          backgroundColor: theme.isDark ? 'rgba(0,0,0,0.2)' : 'transparent',
        }}
        className="border-t px-6 py-2 flex items-center justify-between text-[10px]"
      >
        <span className="truncate max-w-[65%]">
          {brochure.domainKeyword || brochure.brandName} — {brochure.contact.website}
        </span>
        <span className="font-semibold">
          Page {page.pageNumber} of {totalPages}
        </span>
      </footer>
    </div>
  );
}

export function BrochureRenderer({
  brochure,
  templateId,
  customization,
  activePage = 1,
  showAllPages = false,
  scale = 0.72,
  pageSize = 'A4',
  containerRef,
}: BrochureRendererProps) {
  const template = getTemplateSpec(templateId);
  const theme = getEffectiveTheme(template, customization);
  const totalPages = brochure.pages.length;
  const dims = getPagePxDimensions(pageSize);

  const pagesToShow = showAllPages
    ? brochure.pages
    : brochure.pages.filter((p) => p.pageNumber === activePage);

  return (
    <div ref={containerRef} className="flex flex-col items-center gap-6">
      {pagesToShow.map((page) => (
        <div
          key={page.pageNumber}
          style={{
            width: `${dims.widthPx * scale}px`,
            height: `${dims.heightPx * scale}px`,
          }}
          className="relative shrink-0"
        >
          <div
            style={{
              width: `${dims.widthPx}px`,
              height: `${dims.heightPx}px`,
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
            }}
          >
            <SinglePageView
              brochure={brochure}
              page={page}
              totalPages={totalPages}
              template={template}
              theme={theme}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function BrochureExportContainer({
  brochure,
  templateId,
  customization,
  pageSize = 'A4',
  exportRef,
}: {
  brochure: BrochureContent;
  templateId: string;
  customization?: BrochureCustomization;
  pageSize?: PageFormatId;
  exportRef: React.RefObject<HTMLDivElement | null>;
}) {
  const template = getTemplateSpec(templateId);
  const theme = getEffectiveTheme(template, customization);
  const totalPages = brochure.pages.length;
  const dims = getPagePxDimensions(pageSize);

  return (
    <div
      ref={exportRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        left: '-99999px',
        top: 0,
        width: `${dims.widthMm}mm`,
        pointerEvents: 'none',
      }}
    >
      {brochure.pages.map((page) => (
        <SinglePageView
          key={page.pageNumber}
          brochure={brochure}
          page={page}
          totalPages={totalPages}
          template={template}
          theme={theme}
        />
      ))}
    </div>
  );
}

export function TemplateThumbnail({ template }: { template: BrochureTemplate }) {
  const isDark = template.layoutVariant === 'tech-cyber' || template.layoutVariant === 'obsidian-pro';
  const v = template.layoutVariant;

  return (
    <div
      style={{ backgroundColor: template.colors.background }}
      className="relative h-36 w-full overflow-hidden rounded-lg border border-slate-200 p-2.5 flex flex-col justify-between select-none"
    >
      {v === 'magazine-mosaic' ? (
        <div className="h-full flex flex-col gap-1">
          <div style={{ backgroundColor: template.colors.surface }} className="h-8 rounded-sm p-1.5 flex items-center justify-between border border-sky-200">
            <div className="space-y-0.5">
              <div style={{ backgroundColor: template.colors.primary }} className="h-1.5 w-14 rounded" />
              <div style={{ backgroundColor: template.colors.accent }} className="h-1.5 w-10 rounded" />
            </div>
            <div className="h-5 w-10 rounded-sm bg-sky-200/70" />
          </div>
          <div className="grid grid-cols-3 gap-1">
            <div className="h-2.5 rounded-sm bg-sky-100" />
            <div className="h-2.5 rounded-sm bg-emerald-100" />
            <div className="h-2.5 rounded-sm bg-amber-100" />
          </div>
          <div className="grid grid-cols-2 gap-1 flex-1">
            <div className="space-y-0.5">
              <div className="h-2.5 rounded-sm bg-sky-100" />
              <div className="h-2.5 rounded-sm bg-emerald-100" />
              <div className="h-2.5 rounded-sm bg-rose-100" />
            </div>
            <div className="space-y-0.5">
              <div className="h-4 rounded-sm bg-slate-200" />
              <div className="h-3.5 rounded-sm bg-violet-100" />
            </div>
          </div>
        </div>
      ) : v === 'numbered-prospectus' ? (
        <div className="h-full flex flex-col gap-1">
          <div className="h-8 rounded-sm bg-gradient-to-r from-white via-sky-50 to-sky-700 p-1.5 flex items-center border border-slate-200">
            <div style={{ backgroundColor: template.colors.primary }} className="h-2 w-14 rounded" />
          </div>
          <div className="grid grid-cols-12 gap-1 flex-1">
            <div className="col-span-5 space-y-1">
              {[0, 1, 2].map((n) => (
                <div key={n} className="flex items-center gap-1 rounded bg-slate-100 p-0.5">
                  <div style={{ backgroundColor: PASTEL_ROW_PALETTE[n].badge }} className="h-2.5 w-2.5 rounded-full" />
                  <div className="h-1 w-8 rounded bg-slate-400" />
                </div>
              ))}
            </div>
            <div className="col-span-7 grid grid-cols-2 gap-1">
              <div className="rounded bg-slate-100" />
              <div className="rounded bg-sky-200" />
            </div>
          </div>
        </div>
      ) : v === 'sidebar-rail' ? (
        <div className="flex h-full gap-1.5">
          <div style={{ backgroundColor: template.colors.primary }} className="w-7 rounded-sm p-1 flex flex-col justify-between">
            <div className="h-1.5 w-4 rounded bg-white/70" />
            <div className="h-1 w-4 rounded bg-white/40" />
          </div>
          <div className="flex-1 flex flex-col gap-1.5">
            <div style={{ backgroundColor: template.colors.surface }} className="h-9 rounded-sm p-1.5">
              <div style={{ backgroundColor: template.colors.primary }} className="h-1.5 w-14 rounded" />
              <div className="mt-1 h-1 w-10 rounded bg-slate-300" />
            </div>
            <div className="grid grid-cols-2 gap-1 flex-1">
              <div style={{ backgroundColor: template.colors.surface }} className="rounded-sm" />
              <div style={{ backgroundColor: template.colors.surface }} className="rounded-sm" />
            </div>
          </div>
        </div>
      ) : v === 'luxury-frame' ? (
        <div style={{ borderColor: template.colors.accent }} className="h-full border-2 p-2 flex flex-col items-center justify-between">
          <div style={{ backgroundColor: template.colors.accent }} className="h-1 w-8 rounded-full" />
          <div style={{ backgroundColor: template.colors.primary }} className="h-2 w-20 rounded-sm" />
          <div style={{ backgroundColor: template.colors.surface }} className="h-10 w-full rounded-sm border border-amber-200" />
          <div className="grid grid-cols-2 gap-1 w-full">
            <div style={{ backgroundColor: template.colors.surface }} className="h-5 rounded-sm" />
            <div style={{ backgroundColor: template.colors.surface }} className="h-5 rounded-sm" />
          </div>
        </div>
      ) : v === 'diagonal-bold' ? (
        <div className="h-full flex flex-col gap-1.5">
          <div style={{ backgroundColor: template.colors.primary }} className="relative h-12 rounded-md overflow-hidden p-2">
            <div
              style={{ backgroundColor: template.colors.accent, clipPath: 'polygon(60% 0, 100% 0, 100% 100%, 40% 100%)' }}
              className="absolute inset-0"
            />
            <div className="relative z-10 h-2 w-16 rounded bg-white" />
            <div className="relative z-10 mt-1 h-1.5 w-10 rounded bg-white/70" />
          </div>
          <div className="grid grid-cols-2 gap-1.5 flex-1">
            <div style={{ backgroundColor: template.colors.surface }} className="rounded-md" />
            <div style={{ backgroundColor: template.colors.surface }} className="rounded-md" />
          </div>
        </div>
      ) : v === 'culinary-menu' || v === 'arch-botanical' ? (
        <div className="h-full flex flex-col items-center gap-1.5">
          <div style={{ backgroundColor: template.colors.primary }} className="h-2 w-16 rounded-full" />
          <div style={{ backgroundColor: template.colors.accent }} className="h-11 w-14 rounded-t-full opacity-80" />
          <div className="w-full grid grid-cols-2 gap-1 flex-1">
            <div style={{ backgroundColor: template.colors.surface }} className="rounded-sm" />
            <div style={{ backgroundColor: template.colors.surface }} className="rounded-sm" />
          </div>
        </div>
      ) : (
        <div className="h-full flex flex-col gap-1.5">
          <div
            style={{
              background:
                v === 'mesh-glass'
                  ? `linear-gradient(135deg, ${template.colors.primary}, ${template.colors.accent})`
                  : isDark
                  ? template.colors.surface
                  : template.colors.primary,
              borderColor: template.colors.accent,
            }}
            className={`h-11 rounded-md p-2 flex items-center justify-between ${v === 'tech-cyber' ? 'border' : ''}`}
          >
            <div className="space-y-1">
              <div className="h-2 w-16 rounded bg-white/90" />
              <div className="h-1 w-10 rounded bg-white/60" />
            </div>
            <div
              style={{ backgroundColor: template.colors.accent }}
              className={`h-6 w-6 ${template.imageShape === 'circle' ? 'rounded-full' : 'rounded-sm'} opacity-90`}
            />
          </div>
          <div className="grid grid-cols-2 gap-1.5 flex-1">
            <div
              style={{
                backgroundColor: template.colors.surface,
                borderLeft: template.cardStyle === 'left-accent' ? `3px solid ${template.colors.accent}` : undefined,
              }}
              className="rounded-sm p-1.5 space-y-1"
            >
              <div style={{ backgroundColor: isDark ? '#fff' : template.colors.primary }} className="h-1.5 w-10 rounded opacity-70" />
              <div className="h-1 w-full rounded bg-slate-400/40" />
            </div>
            <div
              style={{
                backgroundColor: template.colors.surface,
                borderLeft: template.cardStyle === 'left-accent' ? `3px solid ${template.colors.accent}` : undefined,
              }}
              className="rounded-sm p-1.5 space-y-1"
            >
              <div style={{ backgroundColor: isDark ? '#fff' : template.colors.primary }} className="h-1.5 w-10 rounded opacity-70" />
              <div className="h-1 w-full rounded bg-slate-400/40" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
