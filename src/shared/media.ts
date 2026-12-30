export const photo = (id: string, w = 700) =>
  id ? `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=85` : '/ook-mart-logo.svg';

const NEUTRAL_PRODUCT_SVG =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 120'%3E%3Crect width='120' height='120' rx='16' fill='%23eef2ea'/%3E%3Crect x='34' y='30' width='52' height='60' rx='10' fill='%23dce5d5' stroke='%2399ab92' stroke-width='2'/%3E%3Cpath d='M46 52h28M46 64h20' stroke='%2350694f' stroke-width='3' stroke-linecap='round'/%3E%3C/svg%3E";

export const hasCustomProductPhoto = (item: {
  thumbUrl?: string | null;
  imageUrl?: string | null;
  img?: string;
}): boolean => Boolean(item.thumbUrl || item.imageUrl || (item.img && item.img !== 'photo-1542838132-92c53300491e'));

export const resolveProductPhotoSrc = (
  item: { thumbUrl?: string | null; imageUrl?: string | null; img?: string },
  w = 350,
): string => {
  if (w <= 400 && item.thumbUrl) return item.thumbUrl;
  if (item.imageUrl) return item.imageUrl;
  if (item.thumbUrl) return item.thumbUrl;
  if (item.img && item.img !== 'photo-1542838132-92c53300491e') return photo(item.img, w);
  return NEUTRAL_PRODUCT_SVG;
};

// MOCK: replaced in WP-5
export const categories = [
  ['All essentials', 'photo-1542838132-92c53300491e'],
  ['Fruits & vegetables', 'photo-1619566636858-adf3ef46400b'],
  ['Dairy & eggs', 'photo-1563636619-e9143da7973b'],
  ['Atta, rice & dal', 'photo-1586201375761-83865001e31c'],
  ['Snacks & drinks', 'photo-1621939514649-280e2ee25f60'],
  ['Personal care', 'photo-1608571423902-eed4a5ad8108'],
  ['Home essentials', 'photo-1563453392212-326f5e854473'],
];

export const nav = [
  ['home', 'Discover'],
  ['shop', 'Nearby shops'],
  ['spark', 'Smart Cart AI'],
  ['bag', 'My orders'],
  ['heart', 'Favourites'],
  ['gift', 'Rewards & loyalty'],
  ['list', 'Shopping lists'],
];
