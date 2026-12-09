export const DEFAULT_MAP_TILE_URL =
  'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';

export const DEFAULT_MAP_TILE_ATTRIBUTION = '© OpenStreetMap contributors © CARTO';

export const MAP_TILE_URL: string =
  import.meta.env.VITE_MAP_TILE_URL || DEFAULT_MAP_TILE_URL;

export const MAP_TILE_ATTRIBUTION: string =
  import.meta.env.VITE_MAP_TILE_ATTRIBUTION || DEFAULT_MAP_TILE_ATTRIBUTION;
