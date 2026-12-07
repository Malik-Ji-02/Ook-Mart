export interface DayEarnings {
  id: string;
  dayName: string;
  dateStr: string;
  isToday: boolean;
  baseTotal: number;
  tripsBase: number;
  hours: string;
  basePay: number;
  surge: number;
  tipsBase: number;
  bonus: number;
  status: string;
  statusType: 'live' | 'settled';
  trips: {
    orderId: string;
    shop: string;
    area: string;
    time: string;
    fare: number;
    tip?: number;
  }[];
}

// MOCK: replaced in WP-8c (daywise earnings ledger from server)
export function buildPastDays(
  todayTotal: number,
  todayTrips: number,
  todayBasePay: number,
  todaySurge: number,
  todayTips: number,
  todayBonus: number,
): DayEarnings[] {
  return [
    {
      id: 'day-0',
      dayName: 'Today',
      dateStr: 'Sun, 02 Nov 2026',
      isToday: true,
      baseTotal: todayTotal,
      tripsBase: todayTrips,
      hours: '5h 45m',
      basePay: todayBasePay,
      surge: todaySurge,
      tipsBase: todayTips,
      bonus: todayBonus,
      status: 'Active Shift (In Progress)',
      statusType: 'live',
      trips: [
        {
          orderId: 'OOK-1048',
          shop: 'Sharma General Store',
          area: 'Model Town, H.No 412',
          time: '12:45 PM',
          fare: 55,
          tip: 15,
        },
        {
          orderId: 'OOK-1049',
          shop: 'Aggarwal Daily Needs',
          area: 'Sector 11 HUDA',
          time: '01:20 PM',
          fare: 48,
          tip: 10,
        },
        {
          orderId: 'OOK-1050',
          shop: 'Sri Balaji Stores',
          area: 'GT Road Near Sanjay Chowk',
          time: '02:05 PM',
          fare: 65,
          tip: 20,
        },
        {
          orderId: 'OOK-1051',
          shop: 'Gupta Supermarket',
          area: 'Ansals Sushant City',
          time: '03:15 PM',
          fare: 72,
          tip: 25,
        },
      ],
    },
    {
      id: 'day-1',
      dayName: 'Yesterday',
      dateStr: 'Sat, 01 Nov 2026',
      isToday: false,
      baseTotal: 1620,
      tripsBase: 22,
      hours: '8h 15m',
      basePay: 1180,
      surge: 260,
      tipsBase: 180,
      bonus: 0,
      status: 'Settled · UPI Credited',
      statusType: 'settled',
      trips: [
        {
          orderId: 'OOK-1031',
          shop: 'Sharma General Store',
          area: 'Model Town Block C',
          time: '08:40 PM',
          fare: 60,
          tip: 20,
        },
        {
          orderId: 'OOK-1028',
          shop: 'Sri Balaji Stores',
          area: 'Sector 12 Urban Estate',
          time: '07:15 PM',
          fare: 55,
          tip: 15,
        },
        {
          orderId: 'OOK-1025',
          shop: 'Aggarwal Daily Needs',
          area: 'Insar Bazar Chowk',
          time: '05:50 PM',
          fare: 45,
          tip: 10,
        },
      ],
    },
    {
      id: 'day-2',
      dayName: 'Friday',
      dateStr: '31 Oct 2026',
      isToday: false,
      baseTotal: 1480,
      tripsBase: 20,
      hours: '7h 30m',
      basePay: 1080,
      surge: 240,
      tipsBase: 160,
      bonus: 0,
      status: 'Settled · UPI Credited',
      statusType: 'settled',
      trips: [
        {
          orderId: 'OOK-1014',
          shop: 'Gupta Supermarket',
          area: 'Model Town Link Road',
          time: '09:10 PM',
          fare: 68,
          tip: 25,
        },
        {
          orderId: 'OOK-1009',
          shop: 'Sharma General Store',
          area: 'Sector 11 Park View',
          time: '06:30 PM',
          fare: 52,
          tip: 15,
        },
      ],
    },
    {
      id: 'day-3',
      dayName: 'Thursday',
      dateStr: '30 Oct 2026',
      isToday: false,
      baseTotal: 1050,
      tripsBase: 14,
      hours: '5h 50m',
      basePay: 810,
      surge: 160,
      tipsBase: 80,
      bonus: 0,
      status: 'Settled · UPI Credited',
      statusType: 'settled',
      trips: [
        {
          orderId: 'OOK-0992',
          shop: 'Aggarwal Daily Needs',
          area: 'Model Town Market',
          time: '04:15 PM',
          fare: 45,
          tip: 10,
        },
      ],
    },
    {
      id: 'day-4',
      dayName: 'Wednesday',
      dateStr: '29 Oct 2026',
      isToday: false,
      baseTotal: 1340,
      tripsBase: 18,
      hours: '6h 45m',
      basePay: 980,
      surge: 230,
      tipsBase: 130,
      bonus: 0,
      status: 'Settled · UPI Credited',
      statusType: 'settled',
      trips: [
        {
          orderId: 'OOK-0975',
          shop: 'Sri Balaji Stores',
          area: 'Sector 11 Main Gate',
          time: '07:20 PM',
          fare: 54,
          tip: 15,
        },
      ],
    },
    {
      id: 'day-5',
      dayName: 'Tuesday',
      dateStr: '28 Oct 2026',
      isToday: false,
      baseTotal: 980,
      tripsBase: 13,
      hours: '5h 10m',
      basePay: 750,
      surge: 150,
      tipsBase: 80,
      bonus: 0,
      status: 'Settled · UPI Credited',
      statusType: 'settled',
      trips: [
        {
          orderId: 'OOK-0958',
          shop: 'Sharma General Store',
          area: 'Railway Road Panipat',
          time: '02:40 PM',
          fare: 48,
          tip: 10,
        },
      ],
    },
    {
      id: 'day-6',
      dayName: 'Monday',
      dateStr: '27 Oct 2026',
      isToday: false,
      baseTotal: 1120,
      tripsBase: 15,
      hours: '6h 05m',
      basePay: 860,
      surge: 180,
      tipsBase: 80,
      bonus: 0,
      status: 'Settled · UPI Credited',
      statusType: 'settled',
      trips: [
        {
          orderId: 'OOK-0941',
          shop: 'Gupta Supermarket',
          area: 'Model Town Sector 11',
          time: '06:50 PM',
          fare: 58,
          tip: 12,
        },
      ],
    },
  ];
}
