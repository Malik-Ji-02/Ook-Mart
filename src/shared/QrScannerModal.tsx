import { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { BarcodeScanner } from '@capacitor-mlkit/barcode-scanning';
import jsQR from 'jsqr';
import { useI18n } from '../i18n/I18nContext';
import { Button, Card, Modal, TextField } from '../ui';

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

  const handleClose = () => {
    stopCamera();
    onClose();
  };

  return (
    <Modal
      onClose={handleClose}
      title={mode === 'customer' ? t('scanner.customerTitle') : t('scanner.barcodeTitle')}
      testId="qr-scanner-modal"
    >
      <div className="ui-stack">
        <p className="ui-page-sub">
          {mode === 'customer' ? t('scanner.customerSub') : t('scanner.barcodeSub')}
        </p>

        {scanning ? (
          <Card className="ui-stack-sm">
            <video ref={videoRef} playsInline muted style={{ width: '100%', maxHeight: '220px', borderRadius: '10px', background: '#111' }} />
            <Button variant="secondary" fullWidth onClick={stopCamera}>
              {t('scanner.stopCamBtn')}
            </Button>
          </Card>
        ) : (
          <Button variant="primary" fullWidth onClick={() => { void startScanner(); }}>
            📷 {t('scanner.startCamBtn')}
          </Button>
        )}

        {camError && <div className="ui-field-error" role="alert">{camError}</div>}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!manualValue.trim()) return;
            stopCamera();
            onDetected(parseScannedValue(manualValue));
            onClose();
          }}
          className="ui-stack-sm"
        >
          <TextField
            label={mode === 'customer' ? t('scanner.manualCustLabel') : t('scanner.manualBarcodeLabel')}
            placeholder={mode === 'customer' ? t('scanner.manualCustPlaceholder') : t('scanner.manualBarcodePlaceholder')}
            value={manualValue}
            onChange={(e) => setManualValue(e.target.value)}
          />
          <Button type="submit" variant="secondary" fullWidth>
            {t('scanner.applyManualBtn')}
          </Button>
        </form>
      </div>
    </Modal>
  );
}
