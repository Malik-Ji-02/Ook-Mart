import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

export async function auditCurrentPage(page: Page, screen: string, consoleErrors: string[], scopeSelector?: string): Promise<string[]> {
  const fails: string[] = [];

  // R1-R5, R9, R10 DOM checks
  const domReport = await page.evaluate((sel) => {
    const root: ParentNode = sel ? document.querySelector(sel) || document : document;
    const docOverflow = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
    const inputsBad: string[] = [];
    for (const el of Array.from(root.querySelectorAll('input, select, textarea'))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if ((el as HTMLInputElement).type === 'checkbox' || (el as HTMLInputElement).type === 'radio' || (el as HTMLInputElement).type === 'file') continue;
      const cs = getComputedStyle(el);
      const fsPx = parseFloat(cs.fontSize || '0');
      const borderW = parseFloat(cs.borderTopWidth || '0') + parseFloat(cs.borderBottomWidth || '0');
      const pad = parseFloat(cs.paddingLeft || '0') + parseFloat(cs.paddingRight || '0');
      if (r.height < 42 || fsPx < 15.5 || borderW < 0.5 || pad < 2) {
        inputsBad.push(`${el.tagName.toLowerCase()}(h=${Math.round(r.height)},fs=${fsPx},b=${borderW},p=${pad})`);
      }
    }

    const buttonsBad: string[] = [];
    const nav = document.querySelector('.mobile-bottom-nav, .sticky-action-bar');
    const navRect = nav ? nav.getBoundingClientRect() : null;
    for (const btn of Array.from(root.querySelectorAll('button'))) {
      const r = btn.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (btn.closest('.leaflet-control-container')) continue;
      const cs = getComputedStyle(btn);
      if (r.height < 40 && !btn.classList.contains('text-button') && !btn.classList.contains('pill')) {
        buttonsBad.push(`${(btn.textContent || '').trim().slice(0, 18)}(h=${Math.round(r.height)},px=${Math.round(parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight))})`);
      }
      if (navRect && !btn.closest('.mobile-bottom-nav') && !btn.closest('.sticky-action-bar')) {
        const overlaps = !(r.right <= navRect.left || r.left >= navRect.right || r.bottom <= navRect.top || r.top >= navRect.bottom);
        const totalDocH = Math.max(
          document.documentElement.scrollHeight,
          document.body.scrollHeight,
          (document.querySelector('.app') as HTMLElement | null)?.scrollHeight || 0,
        );
        const spaceBelowBtn = totalDocH - (window.scrollY + r.bottom);
        if (overlaps && spaceBelowBtn < navRect.height - 2 && (btn.classList.contains('primary') || btn.type === 'submit')) {
          buttonsBad.push(`covered:${(btn.textContent || '').trim().slice(0, 18)}`);
        }
      }
    }

    const bodyText = document.body.innerText || '';
    const badText: string[] = [];
    for (const pat of [/\bundefined\b/, /\bNaN\b/, /\[object Object\]/, /\bbps\b/i, /\bOOKBIZ:/, /Lorem ipsum/i]) {
      if (pat.test(bodyText)) badText.push(pat.source);
    }

    const imgsBad: string[] = [];
    for (const img of Array.from(root.querySelectorAll('img'))) {
      const r = img.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (!img.getAttribute('alt') && img.getAttribute('alt') !== '') imgsBad.push('missing-alt');
    }

    return { docOverflow, inputsBad: inputsBad.slice(0, 4), buttonsBad: buttonsBad.slice(0, 4), badText, imgsBad };
  }, scopeSelector);

  if (domReport.docOverflow) fails.push('R1:horizontal-overflow');
  if (domReport.inputsBad.length > 0) fails.push(`R2:inputs(${domReport.inputsBad.join(',')})`);
  if (domReport.buttonsBad.length > 0) fails.push(`R3/R5:buttons(${domReport.buttonsBad.join(',')})`);
  if (domReport.badText.length > 0) fails.push(`R9:jargon(${domReport.badText.join(',')})`);
  if (domReport.imgsBad.length > 0) fails.push(`R10:images(${domReport.imgsBad.join(',')})`);
  if (consoleErrors.length > 0) fails.push(`R8:console(${consoleErrors.length})`);

  // R7 axe-core (serious/critical)
  const axeBuilder = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']);
  if (scopeSelector) axeBuilder.include(scopeSelector);
  const axe = await axeBuilder.analyze();
  const severe = axe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
  if (severe.length > 0) {
    fails.push(`R7:axe(${severe.map((s) => `${s.id}[${s.nodes.map((n) => n.target.join(' ')).slice(0, 2).join(',')}]`).join(';')})`);
  }

  return fails;
}
