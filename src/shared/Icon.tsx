import React from 'react';

export function Icon({ name, size = 20, style }: { name: string; size?: number; style?: React.CSSProperties }) {
  const paths: Record<string, React.ReactNode> = {
    profile: <><circle cx="12" cy="8" r="4" /><path d="M4 21v-2a8 8 0 0 1 16 0v2" /></>,
    sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></>,
    home: <><path d="m3 10 9-7 9 7v10H3Z" /><path d="M9 20v-7h6v7" /></>,
    shop: <><path d="M4 10v10h16V10M3 10l2-7h14l2 7" /><path d="M3 10q3 4 6 0 3 4 6 0 3 4 6 0M9 20v-6h6v6" /></>,
    spark: <><path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5ZM20 2v4m-2-2h4" /></>,
    bag: <><path d="M5 7h14l2 14H3ZM8 8V6a4 4 0 0 1 8 0v2" /></>,
    heart: <path d="M20 5a5 5 0 0 0-8 1 5 5 0 0 0-8-1c-5 5 3 11 8 15 5-4 13-10 8-15Z" />,
    gift: <><path d="M3 9h18v4H3zm2 4v8h14v-8M12 9v12" /><path d="M12 9C2 9 5 0 9 4Zm0 0c10 0 7-9 3-5Z" /></>,
    list: <><path d="M8 5h12M8 12h12M8 19h12M3 5h1M3 12h1M3 19h1" /></>,
    pin: <><path d="M19 10c0 6-7 11-7 11S5 16 5 10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2" /></>,
    search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></>,
    arrow: <path d="M4 12h16m-6-6 6 6-6 6" />,
    chevron: <path d="m9 5 7 7-7 7" />,
    down: <path d="m6 9 6 6 6-6" />,
    bell: <><path d="M5 17h14l-2-4V9a5 5 0 0 0-10 0v4ZM10 21h4" /></>,
    truck: <><path d="M2 5h12v12H2Zm12 5h4l4 5v2h-8" /><circle cx="6" cy="18" r="2" /><circle cx="18" cy="18" r="2" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 6v6l4 2" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    shield: <><path d="m12 2 9 4v6c0 5-9 10-9 10S3 17 3 12V6Z" /><path d="m8 12 3 3 5-6" /></>,
    help: <><circle cx="12" cy="12" r="9" /><path d="M9 9a3 3 0 1 1 4 3v2m-1 3h.01" /></>,
    logout: <><path d="M10 3H4v18h6m4-14 5 5-5 5m-5-5h13" /></>,
    chart: <><path d="M4 3v18h18M8 16v-5m5 5V7m5 9V4" /></>,
    plus: <path d="M12 5v14M5 12h14" />,
    leaf: <><path d="M20 3C5 1 1 12 8 17s15-2 12-14ZM5 21 16 9" /></>,
    ruler: <><path d="m21.7 6.3-5-5a2 2 0 0 0-2.8 0L2.3 12.9a2 2 0 0 0 0 2.8l5 5a2 2 0 0 0 2.8 0l11.6-11.6a2 2 0 0 0 0-2.8ZM9 12l2-2m-4 4 2-2m8-8 2-2" /></>,
    bike: <><circle cx="5.5" cy="17.5" r="3.5" /><circle cx="18.5" cy="17.5" r="3.5" /><path d="M15 6a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm-3 11.5L9 11l4-3 3 3h4M12 17.5V14" /></>,
    car: <><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9C1.5 11.1 1 11.9 1 12.8V16c0 .6.4 1 1 1h2" /><circle cx="7" cy="17" r="2" /><circle cx="17" cy="17" r="2" /></>,
    walk: <><circle cx="13" cy="4" r="2" /><path d="m9 20 3-6-3-2v-4l4 2 3-2m-4 6 4 4" /></>,
    navigation: <polygon points="3 11 22 2 13 21 11 13 3 11" />,
    locate: <><circle cx="12" cy="12" r="10" /><path d="M12 2v4m0 12v4M2 12h4m12 0h4" /><circle cx="12" cy="12" r="3" /></>,
    phone: <><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" /></>,
    wallet: <><path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 1-1 1v2a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V6" /><circle cx="18" cy="14" r="1" /></>,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /></>,
  };
  return (
    <svg width={size} height={size} style={style} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      {paths[name] || paths.bag}
    </svg>
  );
}
