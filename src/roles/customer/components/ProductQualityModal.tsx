import React, { useEffect, useState } from 'react';
import { getAccessToken } from '../../../app/authClient';
import type { ProductQualityInfo } from '../../../data/customerTypes';
import { lookupPublicCatalogApi, reportCatalogItemApi, type CatalogItemDto } from '../../../data/shopDatabase';
import { Badge, Button, ButtonRow, Card, Modal } from '../../../ui';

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
  const [quality, setQuality] = useState<ProductQualityInfo | null>(null);
  const [catalogMeta, setCatalogMeta] = useState<CatalogItemDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [reportNotice, setReportNotice] = useState('');

  useEffect(() => {
    let mounted = true;
    setQuality(null);
    setCatalogMeta(null);
    setLoading(true);
    lookupPublicCatalogApi(productName)
      .then((item) => {
        if (!mounted || !item) return;
        setCatalogMeta(item);
        setQuality({
          productName: item.itemName,
          brand: item.brandName || brand || 'Brand not listed in catalog',
          manufacturer: item.mfgName || 'Manufacturer not listed in catalog',
          countryOfOrigin: 'Not listed in catalog',
          fssaiLicense: item.fssaiCode || 'Not listed on pack',
          certifications: parseJsonStringArray(item.certJson, ['Not listed in catalog']),
          ingredients: parseJsonStringArray(item.ingredJson, ['Ingredients not independently lab-verified']),
          shelfLife: 'Check label on physical pack',
          batchTestingVerified: false,
          qualityEvidence:
            item.qualEvidence ||
            'Catalog metadata generated from pack info. Independently confirm label before dietary decisions.',
          sourceOfInformation: item.sourceRef || 'Ook Mart Global Catalog',
        });
      })
      .catch(() => {
        if (mounted) setCatalogMeta(null);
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
      <Modal onClose={onClose} title={productName}>
        <div className="ui-stack ui-stack--sm ui-text-center">
          <h3>Loading Global Catalog Metadata...</h3>
          <p className="ui-text-muted">Fetching catalog classification & provenance for {productName}.</p>
        </div>
      </Modal>
    );
  }

  if (!quality) {
    return (
      <Modal onClose={onClose} title={productName}>
        <div className="ui-stack ui-stack--sm">
          <h3>Catalog information unavailable</h3>
          <p className="ui-text-muted">
            Ook Mart has no catalog record for this product yet. Check the package label for ingredients,
            certifications, and manufacturer details.
          </p>
        </div>
      </Modal>
    );
  }

  const provenanceLabel =
    catalogMeta?.verifyState === 'admin_verified'
      ? 'Admin Verified Official Data'
      : catalogMeta?.verifyState === 'shopkeeper_confirmed'
        ? 'Shopkeeper-Confirmed HSN / Tax'
        : 'AI-Generated (Unverified)';

  const synthetic = Boolean(catalogMeta?.sourceRef?.startsWith('seed://') || catalogMeta?.enrichSrc?.toLowerCase() === 'seed');

  return (
    <Modal
      onClose={onClose}
      title={quality.productName}
      footer={(
        <ButtonRow>
          {onAddToCart && (
            <Button variant="primary" fullWidth onClick={() => { onAddToCart(productName); onClose(); }}>
              Add to Basket
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>Close</Button>
        </ButtonRow>
      )}
    >
      <div className="ui-stack ui-stack--md">
        <div className="ui-row-wrap">
          <Badge tone="neutral">Product information</Badge>
          <Badge tone={catalogMeta?.verifyState === 'admin_verified' ? 'info' : 'warning'}>
            {synthetic ? 'Sample catalog data' : provenanceLabel}
          </Badge>
        </div>

        {synthetic
          ? <p className="ui-text-muted">{quality.productName} · {quality.brand} · Sample catalog record</p>
          : <p className="ui-text-muted">
              Brand: <strong>{quality.brand}</strong> · Origin: <strong>{quality.countryOfOrigin}</strong> · Manufacturer: <strong>{quality.manufacturer}</strong>
              {catalogMeta?.hsnCode ? ` · HSN ${catalogMeta.hsnCode} (${(catalogMeta.gstBps / 100).toFixed(0)}% GST)` : ''}
            </p>}

        {synthetic && <p role="status">This is sample catalog data. Certifications, licence numbers and ingredients have not been verified. Check the physical package.</p>}
        {!synthetic && <><Card>
          <div className="ui-stack ui-stack--xs">
            <strong>📜 Catalog Classifications & Pack Notes</strong>
            <div className="ui-row-wrap">
              {quality.certifications.map((c) => (
                <Badge key={c} tone="neutral">{c}</Badge>
              ))}
            </div>
            <div className="ui-row-between ui-text-muted">
              <span>FSSAI License: <strong>{quality.fssaiLicense}</strong></span>
              <span>Shelf Life: <strong>{quality.shelfLife}</strong></span>
            </div>
          </div>
        </Card>

        <div className="ui-stack ui-stack--xs">
          <strong>🧪 Listed Ingredients & Composition</strong>
          <ul>
            {quality.ingredients.map((ing, i) => (
              <li key={i}>{ing}</li>
            ))}
          </ul>
        </div>

        </>}
        <Card>
          <div className="ui-stack ui-stack--xs">
            <strong>🔬 Provenance & Audit Status</strong>
            {!synthetic && <p className="ui-text-muted">{quality.qualityEvidence}</p>}
            {!synthetic && <div className="ui-row-between ui-text-muted">
              <span>Source: <strong>{quality.sourceOfInformation}</strong></span>
              {catalogMeta && <Button variant="ghost" size="md" onClick={() => { void handleReport(); }}>🚩 Report inaccuracy</Button>}
            </div>}
            {reportNotice && <div className="ui-banner ui-banner--success">{reportNotice}</div>}
          </div>
        </Card>
      </div>
    </Modal>
  );
}
