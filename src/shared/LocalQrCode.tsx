import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/**
 * Renders any QR string (`OOK-PASS:...` or `upi://pay?...`) completely offline in-browser
 * without contacting any third-party image generator host.
 */
export function LocalQrCode({
  value,
  size = 180,
  ariaLabel = 'QR code',
}: {
  value: string;
  size?: number;
  ariaLabel?: string;
}) {
  const [svgMarkup, setSvgMarkup] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    if (!value) {
      setSvgMarkup('');
      return;
    }
    QRCode.toString(value, { type: 'svg', width: size, margin: 1, errorCorrectionLevel: 'M' })
      .then((svg) => {
        if (!cancelled) setSvgMarkup(svg);
      })
      .catch(() => {
        if (!cancelled) setSvgMarkup('');
      });
    return () => {
      cancelled = true;
    };
  }, [value, size]);

  if (!svgMarkup) {
    return (
      <div
        role="img"
        aria-label={ariaLabel}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          display: 'grid',
          placeItems: 'center',
          background: '#f5f8f0',
          borderRadius: '10px',
          fontSize: '11px',
          color: '#5a6b52',
          margin: '0 auto',
        }}
      >
        QR
      </div>
    );
  }

  return (
    <div
      role="img"
      aria-label={ariaLabel}
      data-qr-value={value}
      style={{ width: `${size}px`, height: `${size}px`, margin: '0 auto', lineHeight: 0 }}
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
}
