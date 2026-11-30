import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeSvgProps {
  url: string;
  size?: number;
  darkColor?: string;
  lightColor?: string;
  className?: string;
}

export function QrCodeSvg({
  url,
  size = 84,
  darkColor = '#0f172a',
  lightColor = '#ffffff',
  className = '',
}: QrCodeSvgProps) {
  const [svgMarkup, setSvgMarkup] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    const safeUrl = url && /^https?:\/\//i.test(url) ? url : `https://${url || 'example.com'}`;
    QRCode.toString(safeUrl, {
      type: 'svg',
      margin: 1,
      width: size,
      color: { dark: darkColor, light: lightColor },
    })
      .then((svg) => {
        if (!cancelled) setSvgMarkup(svg);
      })
      .catch(() => {
        if (!cancelled) setSvgMarkup('');
      });
    return () => {
      cancelled = true;
    };
  }, [url, size, darkColor, lightColor]);

  if (!svgMarkup) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`flex items-center justify-center rounded border border-slate-200 bg-white text-[10px] text-slate-400 ${className}`}
      >
        QR
      </div>
    );
  }

  return (
    <div
      className={`inline-block overflow-hidden rounded bg-white p-1 ${className}`}
      style={{ width: size, height: size }}
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
      aria-label={`QR code for ${url}`}
    />
  );
}
