import { mapFlag, mapNumber, mapOptionalNumber, mapOptionalString, mapOptionalUtcIso, mapString, pickCol } from '../db/rowMapper.js';

export function mapBanner(row: Record<string, unknown>, now = Date.now()) {
  const s = (key: string) => mapOptionalString(pickCol(row, key));
  const n = (key: string) => mapNumber(pickCol(row, key), key);
  const id = mapString(pickCol(row, 'id'), 'id').trim();
  const startUtc = mapOptionalUtcIso(pickCol(row, 'start_utc'));
  const endUtc = mapOptionalUtcIso(pickCol(row, 'end_utc'));
  const deletedUtc = mapOptionalUtcIso(pickCol(row, 'deleted_utc'));
  const isActive = mapFlag(pickCol(row, 'is_active'));
  const status = deletedUtc ? 'deleted' : !isActive ? 'inactive' : startUtc && Date.parse(startUtc) > now
    ? 'scheduled' : endUtc && Date.parse(endUtc) <= now ? 'expired' : 'live';
  const media = s('media_key'), small = s('small_key'), poster = s('poster_key');
  const url = (key: string | null) => key ? '/media/banners/' + key : null;
  return {
    id, cityCode: s('city_code'), titleInternal: s('title_internal')!, advertiserName: s('advertiser_name'), notes: s('notes'),
    altText: s('alt_text')!, kind: s('media_kind') as 'image' | 'video', mediaUrl: url(media)!,
    smallUrl: url(small), posterUrl: url(poster), width: n('width'), height: n('height'),
    durationMs: mapOptionalNumber(pickCol(row, 'duration_ms'), 'duration_ms', true),
    clickKind: s('click_kind') as 'none' | 'shop' | 'service_category' | 'search' | 'external',
    clickTarget: s('click_target'), startUtc, endUtc, isActive, sortOrder: n('sort_order'), status,
  };
}
