import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { QrCode } from 'lucide-react';

interface QRCodeImageProps {
  /** Payload encoded into the QR code (typically qr_url or qr_token). */
  value?: string | null;
  /** Rendered width and height in CSS pixels. */
  size?: number;
  alt?: string;
  className?: string;
}

/** Renders a scannable QR code PNG data URL for a job card token or URL. */
export function QRCodeImage({ value, size = 144, alt = 'Job Card QR Code', className = '' }: QRCodeImageProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const payload = value?.trim();
    if (!payload) {
      setDataUrl(null);
      return;
    }

    QRCode.toDataURL(payload, {
      width: size * 2,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl(null);
      });

    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`flex items-center justify-center bg-white text-[var(--color-neutral-900)] rounded ${className}`}
        aria-label={alt}
      >
        <QrCode className="w-1/2 h-1/2 opacity-40" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={alt}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`block bg-white rounded ${className}`}
    />
  );
}
