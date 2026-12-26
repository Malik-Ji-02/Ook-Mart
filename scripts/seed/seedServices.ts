import type { Knex } from 'knex';
import { uuidV5 } from './prng.js';
import type { SeedEntitiesContext } from './seedTypes.js';

export const SEED_SERVICE_CATEGORIES: Array<{
  slug: string;
  nameEn: string;
  nameHi: string;
  icon: string;
}> = [
  { slug: 'plumbing', nameEn: 'Plumbing & Pipe Repair', nameHi: 'नल व पाइप मरम्मत', icon: 'wrench' },
  { slug: 'electrical', nameEn: 'Electrical & Wiring', nameHi: 'बिजली व वायरिंग', icon: 'spark' },
  { slug: 'ac-appliance', nameEn: 'AC & Appliance Repair', nameHi: 'AC व उपकरण मरम्मत', icon: 'spark' },
  { slug: 'carpentry', nameEn: 'Carpentry & Furniture', nameHi: 'बढ़ई व फर्नीचर कार्य', icon: 'wrench' },
  { slug: 'painting', nameEn: 'Home Painting & Polish', nameHi: 'पेंटिंग व पॉलिश', icon: 'spark' },
  { slug: 'pest-control', nameEn: 'Pest Control', nameHi: 'कीट नियंत्रण', icon: 'shield' },
  { slug: 'home-cleaning', nameEn: 'Deep Home Cleaning', nameHi: 'घर की गहरी सफाई', icon: 'spark' },
  { slug: 'salon-grooming', nameEn: 'Salon & Grooming at Home', nameHi: 'घर पर सैलून व ग्रूमिंग', icon: 'profile' },
  { slug: 'laundry-ironing', nameEn: 'Laundry & Steam Ironing', nameHi: 'लॉन्ड्री व प्रेस सेवा', icon: 'bag' },
  { slug: 'tailoring', nameEn: 'Tailoring & Alterations', nameHi: 'सिलाई व अल्टरेशन', icon: 'bag' },
  { slug: 'tiffin-meals', nameEn: 'Home Tiffin & Meals', nameHi: 'घर का टिफिन व भोजन', icon: 'bag' },
  { slug: 'tuition-coaching', nameEn: 'Home Tuition & Coaching', nameHi: 'होम ट्यूशन व कोचिंग', icon: 'spark' },
  { slug: 'computer-mobile', nameEn: 'Computer & Mobile Repair', nameHi: 'कंप्यूटर व मोबाइल मरम्मत', icon: 'wrench' },
  { slug: 'cctv-security', nameEn: 'CCTV & Smart Locks', nameHi: 'CCTV व सुरक्षा सिस्टम', icon: 'shield' },
  { slug: 'gardening', nameEn: 'Gardening & Lawn Care', nameHi: 'बागवानी व लॉन देखभाल', icon: 'leaf' },
  { slug: 'car-bike-wash', nameEn: 'Car & Bike Wash', nameHi: 'कार व बाइक धुलाई', icon: 'truck' },
  { slug: 'masonry', nameEn: 'Masonry & Waterproofing', nameHi: 'राजमिस्त्री व वॉटरप्रूफिंग', icon: 'wrench' },
  { slug: 'welding', nameEn: 'Welding & Fabrication', nameHi: 'वेल्डिंग व फैब्रिकेशन', icon: 'wrench' },
  { slug: 'water-purifier', nameEn: 'RO & Water Purifier Service', nameHi: 'RO व वाटर प्यूरीफायर सेवा', icon: 'wrench' },
  { slug: 'inverter-solar', nameEn: 'Inverter & Solar Service', nameHi: 'इन्वर्टर व सोलर सेवा', icon: 'spark' },
];

export async function seedServices(trx: Knex, ctx: SeedEntitiesContext): Promise<void> {
  const now = new Date();
  const catIdsBySlug = new Map<string, string>();

  for (let i = 0; i < SEED_SERVICE_CATEGORIES.length; i += 1) {
    const cat = SEED_SERVICE_CATEGORIES[i];
    const id = uuidV5(`service_category:${cat.slug}`);
    catIdsBySlug.set(cat.slug, id);
    const existing = await trx('service_category').where({ id }).first();
    const row = {
      id,
      slug: cat.slug,
      name_en: cat.nameEn,
      name_hi: cat.nameHi,
      icon_name: cat.icon,
      sort_order: i + 1,
      is_active: 1,
    };
    if (existing) {
      await trx('service_category').where({ id }).update(row);
    } else {
      await trx('service_category').insert(row);
    }
  }

  const shop1 = ctx.retailShops[0]?.id;
  const shop2 = ctx.retailShops[1]?.id;
  const cust1 = ctx.customerIds[0];

  const shopConfigs: Array<{ shopId: string; slugs: string[]; services: Array<{ slug: string; title: string; descr: string; pricePaise: number | null; unit: string }> }> = [];
  if (shop1) {
    shopConfigs.push({
      shopId: shop1,
      slugs: ['electrical', 'plumbing', 'water-purifier'],
      services: [
        { slug: 'electrical', title: 'Fan & Switchboard Repair', descr: 'Same-day electrician visit in Sector 11-12.', pricePaise: 24900, unit: 'per visit' },
        { slug: 'plumbing', title: 'Tap & Sink Leak Fix', descr: 'Includes washer replacement and pressure check.', pricePaise: 19900, unit: 'per visit' },
        { slug: 'water-purifier', title: 'RO Filter Check & Service', descr: 'Membrane & sediment filter inspection.', pricePaise: 34900, unit: 'per service' },
      ],
    });
  }
  if (shop2) {
    shopConfigs.push({
      shopId: shop2,
      slugs: ['tiffin-meals', 'laundry-ironing'],
      services: [
        { slug: 'tiffin-meals', title: 'Home-Style Veg Thali Tiffin', descr: 'Freshly cooked 4 rotis, dal, sabzi, rice.', pricePaise: 9000, unit: 'per meal' },
        { slug: 'laundry-ironing', title: 'Steam Press & Fold (10 pcs)', descr: 'Same-evening pickup & delivery.', pricePaise: 12000, unit: 'per bundle' },
      ],
    });
  }

  let firstSvcId: string | null = null;
  let firstCatId: string | null = null;

  for (const cfg of shopConfigs) {
    await trx('shop_store').where({ id: cfg.shopId }).update({ sells_products: 1, offers_services: 1 });
    for (const slug of cfg.slugs) {
      const catId = catIdsBySlug.get(slug)!;
      const pid = uuidV5(`shop_profession:${cfg.shopId}:${slug}`);
      const existing = await trx('shop_profession').where({ id: pid }).first();
      if (existing) {
        await trx('shop_profession').where({ id: pid }).update({ is_active: 1 });
      } else {
        await trx('shop_profession').insert({
          id: pid,
          shop_id: cfg.shopId,
          cat_id: catId,
          is_active: 1,
          created_utc: now,
        });
      }
    }

    for (const svc of cfg.services) {
      const catId = catIdsBySlug.get(svc.slug)!;
      const sid = uuidV5(`shop_service:${cfg.shopId}:${svc.slug}:${svc.title}`);
      if (!firstSvcId) {
        firstSvcId = sid;
        firstCatId = catId;
      }
      const existing = await trx('shop_service').where({ id: sid }).first();
      const row = {
        id: sid,
        shop_id: cfg.shopId,
        cat_id: catId,
        title: svc.title,
        descr_text: svc.descr,
        price_paise: svc.pricePaise,
        price_unit: svc.unit,
        is_active: 1,
        created_utc: now,
      };
      if (existing) {
        await trx('shop_service').where({ id: sid }).update(row);
      } else {
        await trx('shop_service').insert(row);
      }
    }
  }

  if (shop1 && cust1 && firstSvcId && firstCatId) {
    const reqId = uuidV5(`service_request:${shop1}:${cust1}:seed-1`);
    const existing = await trx('service_request').where({ id: reqId }).first();
    if (!existing) {
      await trx('service_request').insert({
        id: reqId,
        shop_id: shop1,
        cust_user_id: cust1,
        service_id: firstSvcId,
        cat_id: firstCatId,
        req_state: 'requested',
        note_text: 'Bedroom ceiling fan regulator making humming noise.',
        pref_slot: 'Today 4 PM - 6 PM',
        addr_line: 'House 42, Model Town, Panipat',
        cust_phone: '+919000000011',
        shop_note: null,
        created_utc: now,
        updated_utc: now,
      });
    }
  }
}
