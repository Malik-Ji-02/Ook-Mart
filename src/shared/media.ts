export const photo = (id: string, w = 700) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=85`;

export const resolveProductPhotoSrc = (
  item: { thumbUrl?: string | null; imageUrl?: string | null; img?: string },
  w = 350,
): string => {
  if (w <= 400 && item.thumbUrl) return item.thumbUrl;
  if (item.imageUrl) return item.imageUrl;
  if (item.thumbUrl) return item.thumbUrl;
  return photo(item.img || 'photo-1542838132-92c53300491e', w);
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
