export type BannerKind = 'image' | 'video';
export type ClickKind = 'none' | 'shop' | 'service_category' | 'search' | 'external';
export interface BannerInput {
  cityCode?: string | null;
  titleInternal: string;
  advertiserName?: string;
  notes?: string;
  altText: string;
  clickKind: ClickKind;
  clickTarget?: string;
  startUtc?: string | null;
  endUtc?: string | null;
  isActive: boolean;
  sortOrder: number;
}
export interface BannerAssets {
  mediaKey: string;
  smallKey: string | null;
  posterKey: string | null;
  mediaKind: BannerKind;
  mediaMime: string;
  mediaBytes: number;
  width: number;
  height: number;
  durationMs: number | null;
}
