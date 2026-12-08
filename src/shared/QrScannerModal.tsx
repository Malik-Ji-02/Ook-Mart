import { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { BarcodeScanner } from '@capacitor-mlkit/barcode-scanning';
import jsQR from 'jsqr';
import { useI18n } from '../i18n/I18nContext';

interface Props {
  mode: 'customer' | 'barcode';
  onDetected: (value: string) => void;
  onClose: () => void;
}

export function QrScannerModal({ mode, onDetected, onClose }: Props) {
  const { t } = useI18n();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [manualValue, setManualValue] = useState('');
  const [camError, setCamError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setScanning(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const parseScannedValue = (raw: string): string => {
    const clean = raw.trim();
    if (clean.startsWith('OOK-PASS:')) {
      return clean.split(':')[1] || clean;
    }
    return clean;
  };

  const startScanner = async () => {
    setCamError(null);

    // Optional test mock hook
    const win = window as unknown as { __OOK_MOCK_SCAN__?: string };
    if (win.__OOK_MOCK_SCAN__) {
      const val = parseScannedValue(win.__OOK_MOCK_SCAN__);
      onDetected(val);
      onClose();
      return;
    }

    if (Capacitor.isNativePlatform()) {
      try {
        const perm = await BarcodeScanner.requestPermissions();
        if (perm.camera !== 'granted' && perm.camera !== 'limited') {
          setCamError(t('scanner.permissionDenied'));
          return;
        }
        const res = await BarcodeScanner.scan();
        const code = res.barcodes?.[0]?.rawValue;
        if (code) {
          onDetected(parseScannedValue(code));
          onClose();
        }
      } catch (err) {
        setCamError(err instanceof Error ? err.message : t('scanner.permissionDenied'));
      }
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setCamError(t('scanner.cameraUnsupported'));
      return;
    }

    let cancelled = false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (cancelled) {
        stream.getTracks().forEach((tr) => tr.stop());
        return;
      }
      streamRef.current = stream;
      setScanning(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const BarcodeDet = (window as unknown as { BarcodeDetector?: new () => { detect: (img: CanvasImageSource) => Promise<Array<{ rawValue: string }>> } }).BarcodeDetector;
      const detector = BarcodeDet ? new BarcodeDet() : null;

      const tick = async () => {
        if (!streamRef.current || !videoRef.current) return;
        const vid = videoRef.current;
        if (vid.readyState >= 2 && vid.videoWidth > 0) {
          if (detector) {
            try {
              const found = await detector.detect(vid);
              if (found.length > 0 && found[0].rawValue) {
                stopCamera();
                onDetected(parseScannedValue(found[0].rawValue));
                onClose();
                return;
              }
            } catch {
              // fallback cleanly to jsQR below
            }
          }
          if (ctx) {
            canvas.width = vid.videoWidth;
            canvas.height = vid.videoHeight;
            ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const qr = jsQR(imgData.data, imgData.width, imgData.height);
            if (qr?.data) {
              stopCamera();
              onDetected(parseScannedValue(qr.data));
              onClose();
              return;
            }
          }
        }
        if (streamRef.current) requestAnimationFrame(() => { void tick(); });
      };
      requestAnimationFrame(() => { void tick(); });
    } catch {
      setCamError(t('scanner.permissionDenied'));
      stopCamera();
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => { stopCamera(); onClose(); }}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '420px' }}>
        <button className="close" onClick={() => { stopCamera(); onClose(); }} aria-label={t('common.close')}>×</button>
        <h2 style={{ fontSize: '18px', color: '#1a492c', margin: '0 0 6px 0' }}>
          {mode === 'customer' ? t('scanner.customerTitle') : t('scanner.barcodeTitle')}
        </h2>
        <p style={{ fontSize: '11.5px', color: '#617257', margin: '0 0 12px 0' }}>
          {mode === 'customer' ? t('scanner.customerSub') : t('scanner.barcodeSub')}
        </p>

        {scanning ? (
          <div style={{ marginBottom: '12px', textAlign: 'center' }}>
            <video ref={videoRef} playsInline muted style={{ width: '100%', maxHeight: '220px', borderRadius: '10px', background: '#111' }} />
            <button type="button" className="outline" style={{ marginTop: '8px' }} onClick={stopCamera}>
              {t('scanner.stopCamBtn')}
            </button>
          </div>
        ) : (
          <button type="button" className="primary wide" style={{ marginBottom: '12px' }} onClick={() => { void startScanner(); }}>
            📷 {t('scanner.startCamBtn')}
          </button>
        )}

        {camError && (
          <div role="alert" style={{ background: '#fff4e5', border: '1px solid #f0b86e', color: '#7c4506', padding: '10px', borderRadius: '8px', fontSize: '11.5px', marginBottom: '12px' }}>
            {camError}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!manualValue.trim()) return;
            stopCamera();
            onDetected(parseScannedValue(manualValue));
            onClose();
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: '8px', borderTop: '1px solid #e6eee0', paddingTop: '12px' }}
        >
          <label style={{ fontSize: '11px', fontWeight: 700, color: '#274d33' }}>
            {mode === 'customer' ? t('scanner.manualCustLabel') : t('scanner.manualBarcodeLabel')}
          </label>
          <input
            className="field"
            style={{ margin: 0, padding: '10px 12px' }}
            placeholder={mode === 'customer' ? t('scanner.manualCustPlaceholder') : t('scanner.manualBarcodePlaceholder')}
            value={manualValue}
            onChange={(e) => setManualValue(e.target.value)}
          />
          <button type="submit" className="outline wide">
            {t('scanner.applyManualBtn')}
          </button>
        </form>
      </div>
    </div>
  );
}
