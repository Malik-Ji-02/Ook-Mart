import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchHomeBanners, recordBannerEvent, type BannerList, type HomeBanner } from '../../data/homeBannersApi';
import { useI18n } from '../../i18n/I18nContext';
import { Button, ButtonRow, Modal } from '../../ui';
import './homeBanners.css';
import { safeBannerUrl } from './bannerNavigation';

const viewed = new Set<string>();
try {
  const saved = JSON.parse(sessionStorage.getItem('ook_banner_views') || '[]');
  if (Array.isArray(saved)) for (const id of saved) if (typeof id === 'string') viewed.add(id);
} catch { /* Storage may be disabled. */ }
function markViewed(id: string) {
  viewed.add(id);
  try { sessionStorage.setItem('ook_banner_views', JSON.stringify([...viewed])); } catch { /* Storage may be disabled. */ }
}
type ConnectionNavigator = Navigator & { connection?: { saveData?: boolean } };

export function HomeBannerCarousel({ children, preview, enabled = true, updateTick = 0 }: { children?: ReactNode; preview?: BannerList; enabled?: boolean; updateTick?: number }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [data, setData] = useState<BannerList | null>(preview || null);
  const [loading, setLoading] = useState(!preview);
  const [failed, setFailed] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hover, setHover] = useState(false);
  const [focused, setFocused] = useState(false);
  const [videoStopped, setVideoStopped] = useState(false);
  const [visible, setVisible] = useState(false);
  const [pageVisible, setPageVisible] = useState(!document.hidden);
  const [manualPlay, setManualPlay] = useState(() => !!preview &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches && !(navigator as ConnectionNavigator).connection?.saveData);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [external, setExternal] = useState<string | null>(null);
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const root = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const touch = useRef<number | null>(null);
  const saveData = (navigator as ConnectionNavigator).connection?.saveData === true;
  useEffect(() => {
    if (preview) return;
    if (!enabled) { setData(null); setLoading(false); return; }
    let alive = true, sequence = 0;
    const load = () => {
      const request = ++sequence;
      fetchHomeBanners().then(result => {
        if (alive && request === sequence) { setData(result); setFailed([]); setLoading(false); }
      }).catch(() => { if (alive && request === sequence) { setData(null); setLoading(false); } });
    };
    load();
    const timer = window.setInterval(load, 60_000);
    const visibility = () => { setPageVisible(!document.hidden); if (!document.hidden) load(); };
    window.addEventListener('focus', load);
    document.addEventListener('visibilitychange', visibility);
    return () => { alive = false; clearInterval(timer); window.removeEventListener('focus', load); document.removeEventListener('visibilitychange', visibility); };
  }, [preview, enabled, updateTick]);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => setReduced(query.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  const items = (data?.items || []).filter(b => !failed.includes(b.id));
  const current = items[index % Math.max(items.length, 1)];
  useEffect(() => {
    const el = root.current;
    if (!el || !('IntersectionObserver' in window)) { setVisible(true); return; }
    const observer = new IntersectionObserver(entries => {
      setVisible(entries[0].intersectionRatio >= 0.5);
    }, { threshold: [0, 0.5] });
    observer.observe(el);
    return () => observer.disconnect();
  }, [current?.id]);
  useEffect(() => {
    if (!current || !visible || !pageVisible || preview || viewed.has(current.id)) return;
    const timer = window.setTimeout(() => {
      if (!viewed.has(current.id)) { markViewed(current.id); recordBannerEvent(current.id, 'view'); }
    }, 1000);
    return () => clearTimeout(timer);
  }, [current?.id, visible, pageVisible, preview]);
  const move = (step: number) => {
    setManualPlay(false); setVideoStopped(false);
    setIndex(i => (i + step + items.length) % Math.max(items.length, 1));
  };
  const running = !paused && !hover && !focused && visible && pageVisible && !reduced && !saveData && !preview;
  useEffect(() => {
    if (!running || !current) return;
    if (items.length < 2 && current.kind === 'image') return;
    const ms = current.kind === 'video' ? Math.min(current.durationMs || 30000, (data?.videoMaxSeconds || 15) * 1000)
      : (data?.intervalSeconds || 5) * 1000;
    const timer = window.setTimeout(() => {
      if (items.length < 2) setVideoStopped(true);
      else setIndex(i => (i + 1) % items.length);
      setManualPlay(false);
    }, ms);
    return () => clearTimeout(timer);
  }, [running, current?.id, current?.kind, current?.durationMs, items.length, data?.intervalSeconds, data?.videoMaxSeconds]);
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    if (((running && !videoStopped && !paused) || manualPlay) && visible && pageVisible) void el.play().catch(() => {});
    else el.pause();
  }, [running, manualPlay, videoStopped, preview, visible, pageVisible, paused, current?.id]);
  useEffect(() => {
    const next = items[(index + 1) % Math.max(items.length, 1)];
    if (!next || items.length < 2 || saveData) return;
    const url = next.posterUrl || next.smallUrl;
    if (url) { const img = new Image(); img.src = url; }
  }, [index, data, saveData]);
  if (loading && !preview) return <div className="home-banner-loading" aria-busy="true" />;
  if (!current) return <>{children}</>;
  function activate(b: HomeBanner) {
    if (!b.clickTarget || b.clickKind === 'none' || preview) return;
    recordBannerEvent(b.id, 'click');
    if (b.clickKind === 'shop') navigate('/customer/shop/' + encodeURIComponent(b.clickTarget));
    else if (b.clickKind === 'service_category') navigate('/customer/services?category=' + encodeURIComponent(b.clickTarget));
    else if (b.clickKind === 'search') navigate('/customer/search?q=' + encodeURIComponent(b.clickTarget));
    else if (b.clickKind === 'external') {
      const url = safeBannerUrl(b.clickTarget);
      if (url) setExternal(url.href);
    }
  }
  const fail = () => setFailed(ids => [...ids, current.id]);
  const showVideo = current.kind === 'video' && !videoStopped && ((!reduced && !saveData) || manualPlay);
  return <>
    <section ref={root} className="home-banner" aria-label={t('banners.carousel')} aria-roledescription="carousel" tabIndex={0}
      onFocus={() => setFocused(true)} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false); }}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      onKeyDown={e => { if (e.key === 'ArrowRight') { e.preventDefault(); move(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); move(-1); } }}
      onTouchStart={e => { touch.current = e.touches[0].clientX; setHover(true); }}
      onTouchEnd={e => { if (touch.current !== null) { const dx = e.changedTouches[0].clientX - touch.current; if (Math.abs(dx) > 45 && items.length > 1) move(dx < 0 ? 1 : -1); } touch.current = null; setHover(false); }}>
      <div className="home-banner-slide" role="group" aria-roledescription="slide" aria-label={t('banners.slideCount', { number: index % items.length + 1, total: items.length })}>
        {showVideo ? <video key={current.id} ref={video} className="home-banner-media" src={current.mediaUrl} poster={current.posterUrl || undefined}
          muted playsInline preload="metadata" aria-label={current.altText} onError={fail}
          onPlay={() => setVideoPlaying(true)} onPause={() => setVideoPlaying(false)}
          onEnded={() => { if (items.length > 1 && !paused) move(1); else { setManualPlay(false); setVideoStopped(true); } }} />
          : <img className="home-banner-media" src={current.kind === 'video' ? current.posterUrl || '' : saveData ? current.smallUrl || current.mediaUrl : current.mediaUrl}
            alt={current.altText} onError={fail} />}
        <span className="home-banner-label">{t('banners.advertisement')}</span>
        {current.clickKind !== 'none' && <Button className="home-banner-action" variant="secondary" onClick={() => activate(current)}>{t('banners.learnMore')}</Button>}
        {current.kind === 'video' &&
          <Button className="home-banner-video-toggle" variant="secondary" onClick={() => {
            if (videoPlaying) { setManualPlay(false); setVideoStopped(true); }
            else { setPaused(false); setVideoStopped(false); setManualPlay(true); }
          }}>{videoPlaying ? t('banners.pauseVideo') : t('banners.playVideo')}</Button>}
      </div>
      {items.length > 1 && <div className="home-banner-controls">
        <Button variant="secondary" className="home-banner-arrow" onClick={() => move(-1)} aria-label={t('banners.previous')}>‹</Button>
        {items.map((b, i) => <Button key={b.id} variant="secondary" aria-label={t('banners.slideCount', { number: i + 1, total: items.length })}
          aria-current={i === index % items.length ? 'true' : undefined} onClick={() => { setIndex(i); setManualPlay(false); }}>{i + 1}</Button>)}
        <Button variant="secondary" className="home-banner-arrow" onClick={() => move(1)} aria-label={t('banners.next')}>›</Button>
        <Button variant="secondary" onClick={() => { setPaused(v => !v); setManualPlay(false); }}>{paused ? t('banners.play') : t('banners.pause')}</Button>
      </div>}
      <span className="home-banner-sr" aria-live="polite">{t('banners.slideCount', { number: index % items.length + 1, total: items.length })}</span>
    </section>
    {external && <Modal title={t('banners.leaving')} onClose={() => setExternal(null)}>
      <p>{new URL(external).hostname}</p>
      <ButtonRow><Button variant="secondary" onClick={() => setExternal(null)}>{t('banners.cancel')}</Button>
        <Button onClick={() => { window.open(external, '_blank', 'noopener,noreferrer'); setExternal(null); }}>{t('banners.continue')}</Button></ButtonRow>
    </Modal>}
  </>;
}
