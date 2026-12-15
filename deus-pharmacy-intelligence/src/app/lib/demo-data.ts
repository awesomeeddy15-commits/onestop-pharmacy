export type ProductStatus = "Healthy" | "Low stock" | "Critical";

export type Product = {
  name: string;
  category: string;
  stock: number;
  reorderLevel: number;
  unitCost: number;
  expiryDate: string;
};

export type SaleItem = {
  productName: string;
  quantity: number;
  unitPrice: number;
};

export type SaleRecord = {
  id: string;
  timestamp: string;
  channel: "Counter POS" | "RetailMan Sync" | "Online Order";
  customerName: string;
  items: SaleItem[];
  totalAmount: number;
};

export type PrescriptionStatus = "Pending Review" | "Verified & Dispensed" | "Rejected";

export type PrescriptionRecord = {
  id: string;
  submittedAt: string;
  patientName: string;
  patientPhone: string;
  prescriber: string;
  medication: string;
  dosageInstructions: string;
  quantity: number;
  status: PrescriptionStatus;
  notes?: string;
};

export const STORAGE_KEY = "deus-pharmacy-inventory-v1";
export const SALES_STORAGE_KEY = "deus-pharmacy-sales-v1";
export const PRESCRIPTIONS_STORAGE_KEY = "deus-pharmacy-prescriptions-v1";

export const demoProducts: Product[] = [
  {
    name: "Paracetamol 500mg",
    category: "Analgesics",
    stock: 420,
    reorderLevel: 100,
    unitCost: 25,
    expiryDate: "2027-08-15",
  },
  {
    name: "Amoxicillin 500mg",
    category: "Antibiotics",
    stock: 18,
    reorderLevel: 30,
    unitCost: 180,
    expiryDate: "2027-01-15",
  },
  {
    name: "Vitamin C 1000mg",
    category: "Supplements",
    stock: 156,
    reorderLevel: 50,
    unitCost: 450,
    expiryDate: "2027-09-20",
  },
  {
    name: "Metformin 500mg",
    category: "Antidiabetics",
    stock: 12,
    reorderLevel: 40,
    unitCost: 120,
    expiryDate: "2027-02-20",
  },
  {
    name: "Cetirizine 10mg",
    category: "Antihistamines",
    stock: 85,
    reorderLevel: 30,
    unitCost: 80,
    expiryDate: "2027-06-10",
  },
];

export const demoSales: SaleRecord[] = [
  {
    id: "RM-1042",
    timestamp: "2026-12-13 10:15",
    channel: "RetailMan Sync",
    customerName: "Walk-in Patient",
    items: [
      { productName: "Paracetamol 500mg", quantity: 4, unitPrice: 50 },
      { productName: "Vitamin C 1000mg", quantity: 2, unitPrice: 650 },
    ],
    totalAmount: 1500,
  },
  {
    id: "RM-1043",
    timestamp: "2026-12-13 13:40",
    channel: "Counter POS",
    customerName: "Ekaette Bassey",
    items: [
      { productName: "Amoxicillin 500mg", quantity: 2, unitPrice: 300 },
    ],
    totalAmount: 600,
  },
];

export const demoPrescriptions: PrescriptionRecord[] = [
  {
    id: "RX-4081",
    submittedAt: "2026-12-13 14:10",
    patientName: "Imaobong Effiong",
    patientPhone: "0803 555 0192",
    prescriber: "Dr. U. Akpan (Uyo Specialist Clinic)",
    medication: "Metformin 500mg",
    dosageInstructions: "1 tablet twice daily after meals for 14 days",
    quantity: 4,
    status: "Pending Review",
    notes: "Monthly diabetes maintenance refill",
  },
  {
    id: "RX-4082",
    submittedAt: "2026-12-13 15:25",
    patientName: "Nsikak Udoh",
    patientPhone: "0812 555 0147",
    prescriber: "Dr. M. Essien (Telemedicine Consult)",
    medication: "Amoxicillin 500mg",
    dosageInstructions: "1 capsule every 8 hours for 5 days",
    quantity: 5,
    status: "Pending Review",
    notes: "Upper respiratory infection",
  },
  {
    id: "RX-4079",
    submittedAt: "2026-12-13 09:45",
    patientName: "Blessing Okon",
    patientPhone: "0706 555 0118",
    prescriber: "Dr. A. Peters",
    medication: "Cetirizine 10mg",
    dosageInstructions: "1 tablet at night for 10 days",
    quantity: 2,
    status: "Verified & Dispensed",
  },
];

export const daysUntil = (
  date: string,
  referenceDate?: Date | null
): number | null => {
  if (!referenceDate) return null;

  const [year, month, day] = date.split("-").map(Number);
  const expiry = new Date(year, month - 1, day);
  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  return Math.ceil(
    (expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );
};

export const getStockStatus = (product: Product): ProductStatus => {
  if (product.stock <= product.reorderLevel * 0.5) return "Critical";
  if (product.stock <= product.reorderLevel) return "Low stock";
  return "Healthy";
};

export const formatCurrency = (amount: number): string =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(amount);