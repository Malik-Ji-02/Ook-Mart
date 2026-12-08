import React, { useEffect, useState } from 'react';
import { getAccessToken } from '../../../app/authClient';
import { ProductQualityInfo, customerStore } from '../../../data/customerStore';
import { lookupPublicCatalogApi, reportCatalogItemApi, type CatalogItemDto } from '../../../data/shopDatabase';

interface Props {
  productName: string;
  brand?: string;
  onClose: () => void;
  onAddToCart?: (name: string) => void;
}

function parseJsonStringArray(raw: string | null | undefined, fallback: string[]): string[] {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed.map(String) : fallback;
  } catch {
    return fallback;
  }
}

export default function ProductQualityModal({ productName, brand, onClose, onAddToCart }: Props) {
  const initialLocal = customerStore.getProductQuality(productName);
  const [quality, setQuality] = useState<ProductQualityInfo | null>(initialLocal);
  const [catalogMeta, setCatalogMeta] = useState<CatalogItemDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [reportNotice, setReportNotice] = useState('');

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    lookupPublicCatalogApi(productName)
      .then((item) => {
        if (!mounted || !item) return;
        setCatalogMeta(item);
        setQuality({
          productName: item.itemName,
          brand: item.brandName || brand || 'Local Brand',
          manufacturer: item.mfgName || item.brandName || 'Packaged Producer',
          countryOfOrigin: 'India',
          fssaiLicense: item.fssaiCode || 'Not listed on pack',
          certifications: parseJsonStringArray(item.certJson, ['Standard retail packaged product']),
          ingredients: parseJsonStringArray(item.ingredJson, ['Ingredients not independently lab-verified']),
          shelfLife: 'Check label on physical pack',
          batchTestingVerified: item.verifyState === 'admin_verified',
          qualityEvidence:
            item.qualEvidence ||
            'Catalog metadata generated from pack info. Independently confirm label before dietary decisions.',
          sourceOfInformation: item.sourceRef || 'Ook Mart Global Catalog',
          qualityGrade: item.verifyState === 'admin_verified' ? 'A+' : 'B+',
          valueScore: item.verifyState === 'admin_verified' ? 4.9 : 4.2,
        });
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [productName, brand]);

  const handleReport = async () => {
    if (!catalogMeta) return;
    if (!getAccessToken()) {
      setReportNotice('Sign in to report inaccurate catalog details.');
      return;
    }
    try {
      await reportCatalogItemApi(catalogMeta.catItemId, 'User flagged metadata for review from Quality Modal');
      setReportNotice('Thank you! Flagged for catalog verification review.');
    } catch {
      setReportNotice('Unable to submit report right now.');
    }
  };

  if (!quality && loading) {
    return (
      <div className="modal-backdrop" onClick={onClose}>
        <div className="modal quality-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '540px', textAlign: 'center', padding: '40px 20px' }}>
          <div style={{ fontSize: '32px', marginBottom: '12px' }}>🔍</div>
          <h3 style={{ margin: '0 0 8px 0', color: '#1c4a2f' }}>Loading Global Catalog Metadata...</h3>
          <p style={{ color: '#7a856f', fontSize: '12px' }}>Fetching catalog classification & provenance for {productName}.</p>
        </div>
      </div>
    );
  }

  if (!quality) return null;

  const provenanceLabel =
    catalogMeta?.verifyState === 'admin_verified'
      ? 'Admin Verified Official Data'
      : catalogMeta?.verifyState === 'shopkeeper_confirmed'
        ? 'Shopkeeper-Confirmed HSN / Tax'
        : 'AI-Generated (Unverified)';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal quality-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '540px' }}>
        <button className="close" onClick={onClose} aria-label="Close">×</button>

        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
          <span style={{ background: '#e9f3df', color: '#285e3c', padding: '6px 12px', borderRadius: '20px', fontSize: '11px', fontWeight: 700 }}>
            🛡️ PRODUCT QUALITY INTELLIGENCE
          </span>
          <span
            style={{
              background: catalogMeta?.verifyState === 'admin_verified' ? '#e0f2fe' : '#fef3c7',
              color: catalogMeta?.verifyState === 'admin_verified' ? '#0369a1' : '#92400e',
              padding: '4px 8px',
              borderRadius: '6px',
              fontSize: '10px',
              fontWeight: 700,
            }}
          >
            {provenanceLabel}
          </span>
        </div>

        <h2 style={{ fontSize: '20px', margin: '0 0 6px 0', color: '#1c4a2f' }}>{quality.productName}</h2>
        <p style={{ color: '#7a856f', fontSize: '12px', margin: '0 0 16px 0' }}>
          Brand: <strong>{quality.brand}</strong> · Origin: <strong>{quality.countryOfOrigin}</strong> · Manufacturer: <strong>{quality.manufacturer}</strong>
          {catalogMeta?.hsnCode ? ` · HSN ${catalogMeta.hsnCode} (${(catalogMeta.gstBps / 100).toFixed(0)}% GST)` : ''}
        </p>

        <div style={{ background: '#f6f9f0', border: '1px solid #dce8ce', borderRadius: '10px', padding: '14px', marginBottom: '16px' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#315e3b', marginBottom: '8px' }}>
            📜 Catalog Classifications & Pack Notes
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
            {quality.certifications.map((c) => (
              <span key={c} style={{ background: '#ffffff', border: '1px solid #c8dbc0', color: '#2e5d38', padding: '3px 8px', borderRadius: '5px', fontSize: '10.5px', fontWeight: 600 }}>
                {c}
              </span>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: '#68775f' }}>
            <span>FSSAI License: <strong style={{ color: '#254e33' }}>{quality.fssaiLicense}</strong></span>
            <span>Shelf Life: <strong style={{ color: '#254e33' }}>{quality.shelfLife}</strong></span>
          </div>
        </div>

        <div style={{ marginBottom: '16px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#284d33', marginBottom: '8px' }}>
            🧪 Listed Ingredients & Composition
          </div>
          <ul style={{ margin: 0, paddingLeft: '18px', color: '#55694f', fontSize: '11px', lineHeight: '1.7' }}>
            {quality.ingredients.map((ing, i) => (
              <li key={i}>{ing}</li>
            ))}
          </ul>
        </div>

        <div style={{ background: '#ffffff', border: '1.5px solid #d9e6cc', borderRadius: '10px', padding: '14px', marginBottom: '14px' }}>
          <strong style={{ fontSize: '11.5px', color: '#285e3c', display: 'block', marginBottom: '6px' }}>
            🔬 Provenance & Audit Status
          </strong>
          <p style={{ margin: '0 0 10px 0', fontSize: '11px', color: '#4a6247', lineHeight: '1.6' }}>
            {quality.qualityEvidence}
          </p>
          <div style={{ fontSize: '9.5px', color: '#828e75', borderTop: '1px solid #edf2e5', paddingTop: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Source: <strong>{quality.sourceOfInformation}</strong></span>
            {catalogMeta && (
              <button type="button" className="text-button" onClick={() => { void handleReport(); }} style={{ fontSize: '10px' }}>
                🚩 Report inaccuracy
              </button>
            )}
          </div>
          {reportNotice && <div style={{ fontSize: '10.5px', color: '#285e3c', marginTop: '6px', fontWeight: 600 }}>{reportNotice}</div>}
        </div>

        <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
          {onAddToCart && (
            <button className="primary" style={{ flex: 1, padding: '12px' }} onClick={() => { onAddToCart(productName); onClose(); }}>
              Add to Basket
            </button>
          )}
          <button className="outline" style={{ padding: '12px 20px' }} onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
