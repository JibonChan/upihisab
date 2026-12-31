import type { PaymentApp } from '../types';
import { getTodayISO, getYesterdayISO } from '../utils/format';

export interface SampleScreenshot {
  id: string;
  label: string;
  source: PaymentApp;
  description: string;
  getOcrText: () => string;
}

export const SAMPLE_SCREENSHOTS: SampleScreenshot[] = [
  {
    id: 'gpay_scroll_real',
    label: 'GPay • Scrolling History',
    source: 'gpay',
    description: 'Dark-mode list with monthly header, wrapped names & same-day repeats',
    getOcrText: () => `Search transactions
Status
Payment method
Date
2026
December ₹65,748.51
BIJOY DAS ₹30
31 December
Partha pratim kalita ₹5,000
31 December
Blinkit ₹297
30 December
Lallan pan shop ₹115
30 December
Mr JAMAL SHEIKH ₹13
30 December
RUMI BEGUM ₹90
30 December
Rishi Mazumdar ₹54
30 December
autope payment ₹1,068.60
solutions private lim...
30 December
AS01UC0620 ₹10
30 December
MASTER PAN SHOP ₹13
30 December
Zudio Guwahati W046 ₹597
Conversion Z654
30 December
MASTER PAN SHOP ₹13
30 December
MASTER PAN SHOP ₹13
30 December
MALATI MANI DAS ₹15
30 December
Diganta Paratha ₹70
30 December
Kabil Chicken Shop ₹280
30 December`,
  },
  {
    id: 'gpay_today',
    label: 'GPay • Today (6 txns)',
    source: 'gpay',
    description: 'Swiggy, Uber, Blinkit, Chai Point, a failed payment & cashback',
    getOcrText: () => {
      const today = getTodayISO();
      const [y, m, d] = today.split('-').map(Number);
      const dateStr = new Date(y, m - 1, d).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      return `Google Pay
Transaction History
${dateStr}
Swiggy
${dateStr}, 1:18 PM
-₹428.00
UPI Transaction ID: 436512890123
Completed

Chai Point
${dateStr}, 10:42 AM
-₹145
Completed

Blinkit Grocery
${dateStr}, 9:15 AM
-₹684.50
Completed

Uber India
${dateStr}, 8:30 AM
-₹219
Completed

Myntra Retail
${dateStr}, 3:10 PM
-₹1,499
Failed

Cashback Reward
${dateStr}, 4:00 PM
+₹50
Completed`;
    },
  },
  {
    id: 'phonepe_today',
    label: 'PhonePe • Today (5 txns)',
    source: 'phonepe',
    description: 'Zomato, HPCL Petrol, Jio Recharge, Apollo Pharmacy & friend transfer',
    getOcrText: () => {
      const today = getTodayISO();
      const [y, m, d] = today.split('-').map(Number);
      const dateStr = new Date(y, m - 1, d).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      return `PhonePe
History
Download Statement
${dateStr}

Paid to Zomato
₹560
12:55 PM • Debited from XXXX 4821
UTR: 436598765432

Paid to HPCL Petrol Bunk
₹1,200
9:40 AM • Debited from XXXX 4821
UTR: 436598761111

Paid to Jio Prepaid Recharge
₹299
11:05 AM • Debited from XXXX 4821

Paid to Apollo Pharmacy
₹342.50
5:20 PM • Debited from XXXX 4821

Received from Rahul Sharma
+₹800
6:15 PM • Credited to XXXX 4821`;
    },
  },
  {
    id: 'gpay_yesterday',
    label: 'GPay • Yesterday (4 txns)',
    source: 'gpay',
    description: 'DMart, Metro, Netflix & pending payment',
    getOcrText: () => {
      const yest = getYesterdayISO();
      const [y, m, d] = yest.split('-').map(Number);
      const dateStr = new Date(y, m - 1, d).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      return `Google Pay
Transaction History
${dateStr}

DMart Retail
${dateStr}, 7:10 PM
-₹1,840
Completed

Metro Rail Card
${dateStr}, 6:30 PM
-₹200
Completed

Netflix India
${dateStr}, 11:00 AM
-₹649
Completed

BookMyShow
${dateStr}, 9:05 PM
-₹520
Pending`;
    },
  },
];
