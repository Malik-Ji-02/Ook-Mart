export type Product = {
  id: string;
  shopId?: string;
  shopName?: string;
  availableQty?: number;
  inStock?: boolean;
  hsnConf?: boolean;
  name: string;
  size: string;
  price: number;
  original_price?: number;
  mrpPaise?: number;
  sellPaise?: number;
  catItemId?: string;
  imageUrl?: string | null;
  thumbUrl?: string | null;
  photoSource?: 'shop' | 'catalog' | 'none';
  img: string;
  brand: string;
  category: string;
};

export type Shop = {
  id: string;
  name: string;
  tag: string;
  city: string;
  state: string;
  address: string;
  img: string;
  lat: number;
  lng: number;
  rating: number | null;
  time: string;
  fee: string;
  min: number;
  offer: string;
  badge: string;
  delivRadKm?: number;
  isDeliverable?: boolean;
  color: string;
  isOpen?: boolean;
  isDelivNow?: boolean;
  ownDelivOnly?: boolean;
  billCat?: 'local' | 'gst';
  verifyState?: string;
  phone?: string;
  owner?: string;
  timing?: string;
  pincode?: string;
  landmark?: string;
  deliveryRadius?: number;
  distance?: string;
  products: Product[];
};

export interface PanipatPreset {
  name: string;
  suburb: string;
  desc: string;
  lat: number;
  lng: number;
  landmark: string;
  pincode: string;
}

export const defaultPanipatLocation = {
  lat: 29.3885,
  lng: 76.9652,
  address: 'Model Town, Panipat, Haryana',
  pincode: '132103',
  landmark: 'Near Shivaji Stadium',
};

export const panipatPresets: PanipatPreset[] = [
  { name: 'Model Town, Panipat', suburb: 'Model Town', desc: 'Shivaji Stadium & Model Town Central Market', lat: 29.3885, lng: 76.9652, landmark: 'Shivaji Stadium Gate 1', pincode: '132103' },
  { name: 'GT Road / Sanjay Chowk', suburb: 'GT Road', desc: 'Central Bus Stand, Red Light Chowk & Mall', lat: 29.3951, lng: 76.9723, landmark: 'Opp. Sanjay Chowk Flyover', pincode: '132103' },
  { name: 'Sector 11-12 HUDA', suburb: 'Sector 11-12', desc: 'HUDA Commercial Market & City Green Park', lat: 29.4021, lng: 76.9554, landmark: 'HUDA Commercial Complex', pincode: '132103' },
  { name: 'Insar Bazar, Old City', suburb: 'Old City', desc: 'Historic Spice Market, Grain Mandi & Quila Area', lat: 29.3925, lng: 76.9782, landmark: 'Insar Bazar Clock Tower', pincode: '132103' },
  { name: 'Eldeco Estate One', suburb: 'Sector 40', desc: 'Sector 40, GT Karnal National Highway Township', lat: 29.3654, lng: 76.9928, landmark: 'Eldeco Estate Main Arch', pincode: '132108' },
  { name: 'Panipat Junction', suburb: 'Station Road', desc: 'Northern Railway Main Junction & Goods Shed', lat: 29.3900, lng: 76.9680, landmark: 'Platform 1 Main Exit', pincode: '132103' },
  { name: 'Sector 18 Industrial Area', suburb: 'Sector 18', desc: 'Textile Mills, North Toll Plaza & Highway Hub', lat: 29.4180, lng: 76.9850, landmark: 'Panipat Toll Gate', pincode: '132103' },
  { name: 'Sector 25 / Transport Nagar', suburb: 'Sector 25', desc: 'Handloom Export Zone & Logistics Complex', lat: 29.4110, lng: 76.9420, landmark: 'Transport Nagar Gate', pincode: '132103' },
];
