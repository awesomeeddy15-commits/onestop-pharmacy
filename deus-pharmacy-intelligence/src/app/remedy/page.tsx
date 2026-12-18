"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Sidebar } from "../components/Sidebar";
import { RemedySparkleIcon } from "../components/RemedyFloatingPanel";
import {
  PRESCRIPTIONS_STORAGE_KEY,
  STORAGE_KEY,
  demoPrescriptions,
  demoProducts,
  formatCurrency,
  type PrescriptionRecord,
  type Product,
} from "../lib/demo-data";

export type UserRole = "customer" | "pharmacist" | "admin";
export const ROLE_STORAGE_KEY = "deus_active_role";

type AssistantMode = "clinical" | "operations" | "patient";

type ProductInsight = {
  name: string;
  stock: number;
  unitCost: number;
  retailPrice: number;
  reorderLevel: number;
  expiryDate?: string;
  category?: string;
};

type RestockItem = {
  name: string;
  currentStock: number;
  suggestedOrderQty: number;
  estimatedCost: number;
};

type InteractionResult = {
  pair: string;
  severity: "Major" | "Moderate" | "Low / Safe";
  summary: string;
  guidance: string;
};

type ChatMessage = {
  id: string;
  sender: "remedy" | "user";
  text: string;
  tag?: string;
  timestamp: string;
  productCard?: ProductInsight;
  restockList?: RestockItem[];
  interactionCard?: InteractionResult;
};

const PATIENT_PROMPTS = [
  "Do you have Amoxicillin 500mg in stock?",
  "Safe home remedy for mild headache & fever?",
  "Where are your Uyo branches located?",
  "Can I reserve medication for 8:00 AM pickup?",
];

const CLINICAL_PROMPTS = [
  "Check interaction: Ibuprofen & Warfarin",
  "Check interaction: Ciprofloxacin & Metformin",
  "Dosage & counseling notes for Amoxicillin 500mg",
  "Safe home remedy for mild headache & fever?",
];

const OPERATIONS_PROMPTS = [
  "Generate restock purchase order for low stock",
  "Audit expiring batches & stock value at risk",
  "Give me a full shift & revenue margin briefing",
  "Show pending prescriptions awaiting review",
];

const KNOWN_INTERACTIONS: Array<{
  drugs: [string, string];
  severity: InteractionResult["severity"];
  summary: string;
  guidance: string;
}> = [
  {
    drugs: ["ibuprofen", "warfarin"],
    severity: "Major",
    summary: "Increased risk of serious gastrointestinal and systemic bleeding.",
    guidance:
      "Avoid concurrent NSAID use with Warfarin unless explicitly directed by a physician. Consider Paracetamol (within 4g/day max) as a safer analgesic alternative.",
  },
  {
    drugs: ["ciprofloxacin", "metformin"],
    severity: "Moderate",
    summary: "Fluoroquinolones can cause dysglycemia (hypo- or hyperglycemia) in patients on antidiabetics.",
    guidance:
      "Counsel patient to monitor blood glucose closely during antibiotic therapy and watch for signs of low blood sugar.",
  },
  {
    drugs: ["amoxicillin", "methotrexate"],
    severity: "Major",
    summary: "Penicillins may reduce renal clearance of Methotrexate, raising toxicity risk.",
    guidance:
      "Verify prescriber awareness and monitor closely for hematologic or mucosal toxicity.",
  },
  {
    drugs: ["paracetamol", "ibuprofen"],
    severity: "Low / Safe",
    summary: "No direct pharmacokinetic interaction; distinct mechanisms of action.",
    guidance:
      "Safe when dosed appropriately and staggered if needed, provided patient has no hepatic (Paracetamol) or renal/GI ulcer (Ibuprofen) contraindications.",
  },
  {
    drugs: ["cetirizine", "alcohol"],
    severity: "Moderate",
    summary: "Additive central nervous system depression and drowsiness.",
    guidance:
      "Advise patient to avoid alcohol and use caution when driving or operating machinery.",
  },
];

function getTimeStamp() {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function RemedyPortalPage() {
  const [role, setRole] = useState<UserRole>("admin");
  const [products, setProducts] = useState<Product[]>(demoProducts);
  const [prescriptions, setPrescriptions] =
    useState<PrescriptionRecord[]>(demoPrescriptions);
  const [afterHours, setAfterHours] = useState<boolean>(false);
  const [nowTimestamp, setNowTimestamp] = useState<number | null>(null);
  const [mode, setMode] = useState<AssistantMode>("clinical");
  const [input, setInput] = useState<string>("");

  const isStaff = role === "admin" || role === "pharmacist";
  const isAdmin = role === "admin";

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      sender: "remedy",
      tag: "Remedy Intelligence Engine · Uyo",
      timestamp: "",
      text: "Welcome to Remedy. Ask me to check medication availability, screen drug interactions, review Uyo branch hours, or queue a prescription refill.",
    },
  ]);

  const [sideTab, setSideTab] = useState<"refill" | "queue" | "interactions">("refill");

  // Refill / Reservation State
  const [refillPatient, setRefillPatient] = useState("");
  const [refillPhone, setRefillPhone] = useState("");
  const [refillMed, setRefillMed] = useState(demoProducts[0].name);
  const [refillQty, setRefillQty] = useState(2);
  const [refillNotes, setRefillNotes] = useState("");
  const [bannerMessage, setBannerMessage] = useState("");

  // Quick Clinical Interaction Checker State
  const [drugA, setDrugA] = useState("Ibuprofen");
  const [drugB, setDrugB] = useState("Warfarin");

  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const hour = new Date().getHours();
    setAfterHours(hour < 8 || hour >= 21);
    setNowTimestamp(Date.now());

    setMessages((prev) =>
      prev.map((msg) =>
        msg.id === "welcome" && !msg.timestamp
          ? { ...msg, timestamp: getTimeStamp() }
          : msg
      )
    );

    try {
      const savedRole = localStorage.getItem(ROLE_STORAGE_KEY) as UserRole | null;
      if (savedRole === "customer" || savedRole === "pharmacist" || savedRole === "admin") {
        setRole(savedRole);
        if (savedRole === "customer") {
          setMode("patient");
          setSideTab("refill");
        }
      }

      const savedProducts = localStorage.getItem(STORAGE_KEY);
      if (savedProducts) {
        const parsed = JSON.parse(savedProducts);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setProducts(parsed);
          setRefillMed(parsed[0].name);
        }
      }

      const savedRx = localStorage.getItem(PRESCRIPTIONS_STORAGE_KEY);
      if (savedRx) {
        const parsedRx = JSON.parse(savedRx);
        if (Array.isArray(parsedRx)) {
          setPrescriptions(parsedRx);
        }
      }
    } catch (error) {
      console.error("Could not load operational data for Remedy:", error);
    }
  }, []);

  // Enforce view lockouts whenever role changes
  const handleRoleSwitch = (nextRole: UserRole) => {
    setRole(nextRole);
    localStorage.setItem(ROLE_STORAGE_KEY, nextRole);

    if (nextRole === "customer") {
      setMode("patient");
      if (sideTab === "queue") setSideTab("refill");
    } else if (nextRole === "pharmacist" && mode === "operations") {
      setMode("clinical");
    } else if (nextRole === "admin") {
      setMode("operations");
    }
  };

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages]);

  const metrics = useMemo(() => {
    const totalSkus = products.length;
    const lowStockItems = products.filter(
      (p) => p.stock > 0 && p.stock <= (p.reorderLevel ?? 15)
    );
    const outOfStockItems = products.filter((p) => p.stock <= 0);
    const pendingRx = prescriptions.filter((rx) => rx.status === "Pending Review");

    const totalCostValue = products.reduce(
      (sum, p) => sum + p.stock * p.unitCost,
      0
    );
    const totalRetailValue = products.reduce(
      (sum, p) => sum + p.stock * Math.round(p.unitCost * 1.35),
      0
    );

    const expiringSoon =
      nowTimestamp === null
        ? []
        : products.filter((p) => {
            if (!p.expiryDate) return false;
            const exp = new Date(p.expiryDate);
            const diffDays = (exp.getTime() - nowTimestamp) / (1000 * 60 * 60 * 24);
            return diffDays <= 90;
          });

    return {
      totalSkus,
      lowStockItems,
      outOfStockItems,
      pendingRx,
      totalCostValue,
      totalRetailValue,
      expiringSoon,
    };
  }, [products, prescriptions, nowTimestamp]);

  const evaluateInteraction = (first: string, second: string): InteractionResult => {
    const a = first.toLowerCase().trim();
    const b = second.toLowerCase().trim();

    const found = KNOWN_INTERACTIONS.find(
      (item) =>
        (a.includes(item.drugs[0]) && b.includes(item.drugs[1])) ||
        (a.includes(item.drugs[1]) && b.includes(item.drugs[0]))
    );

    if (found) {
      return {
        pair: `${first.trim()} + ${second.trim()}`,
        severity: found.severity,
        summary: found.summary,
        guidance: found.guidance,
      };
    }

    return {
      pair: `${first.trim()} + ${second.trim()}`,
      severity: "Low / Safe",
      summary: "No major interaction flagged in Remedy's core screening ruleset.",
      guidance:
        "Confirm patient allergies, renal/hepatic function, and duplicate active ingredients before dispensing.",
    };
  };

  const generateRemedyResponse = (prompt: string): ChatMessage => {
    const q = prompt.toLowerCase().trim();
    const stamp = getTimeStamp();

    // 1. Conversational Greetings
    if (
      /^(hi|hello|hey|good morning|good afternoon|good evening|how are you|how's it going|what's up)\b/.test(
        q
      )
    ) {
      return {
        id: String(Date.now() + 1),
        sender: "remedy",
        tag: isStaff ? "Staff Command Ready · Uyo" : "One Stop Pharmacy · Uyo",
        timestamp: stamp,
        text: isStaff
          ? `Doing well and synced with One Stop Pharmacy's Uyo desk (${metrics.totalSkus} SKUs active, ${metrics.pendingRx.length} prescriptions in queue). What would you like to review?`
          : "Hello! Welcome to One Stop Pharmacy. I can check medication availability at our Uyo branches, share safe home-care tips, or help reserve your prescription for pickup.",
      };
    }

    // 2. Role Guardrail for Restricted Operations / Financial Queries
    const isOpsQuery =
      q.includes("restock") ||
      q.includes("purchase order") ||
      q.includes("reorder") ||
      q.includes("valuation") ||
      q.includes("margin") ||
      q.includes("wholesale") ||
      q.includes("audit") ||
      q.includes("expir");

    if (isOpsQuery && !isStaff) {
      return {
        id: String(Date.now() + 1),
        sender: "remedy",
        tag: "Access Restricted",
        timestamp: stamp,
        text: "Inventory valuations, wholesale margins, and procurement audits are restricted to signed-in pharmacy staff and managers. I can still check public medication availability or queue a prescription refill for you.",
      };
    }

    // 3. Drug Interaction Queries (Available to Clinical Staff & Patients)
    if (
      q.includes("interaction") ||
      q.includes("combine") ||
      q.includes("together") ||
      q.includes(" & ") ||
      q.includes(" and ")
    ) {
      const matchedInteraction = KNOWN_INTERACTIONS.find(
        (item) => q.includes(item.drugs[0]) && q.includes(item.drugs[1])
      );
      if (matchedInteraction) {
        const result: InteractionResult = {
          pair: `${matchedInteraction.drugs[0].toUpperCase()} + ${matchedInteraction.drugs[1].toUpperCase()}`,
          severity: matchedInteraction.severity,
          summary: matchedInteraction.summary,
          guidance: matchedInteraction.guidance,
        };
        return {
          id: String(Date.now() + 1),
          sender: "remedy",
          tag: `Clinical Screening · ${result.severity}`,
          timestamp: stamp,
          interactionCard: result,
          text: `${result.summary} ${result.guidance}`,
        };
      }
    }

    // 4. Restock Purchase Order Generator (Admin / Staff Only)
    if (isStaff && (q.includes("restock") || q.includes("purchase order") || q.includes("reorder"))) {
      const candidates = [...metrics.outOfStockItems, ...metrics.lowStockItems];
      if (candidates.length === 0) {
        return {
          id: String(Date.now() + 1),
          sender: "remedy",
          tag: "Procurement Clear",
          timestamp: stamp,
          text: "Every SKU in your catalog is currently above its reorder level. No urgent restock order is required.",
        };
      }

      const restockList: RestockItem[] = candidates.map((p) => {
        const target = Math.max((p.reorderLevel ?? 15) * 3, 30);
        const suggestedOrderQty = Math.max(target - p.stock, 10);
        return {
          name: p.name,
          currentStock: p.stock,
          suggestedOrderQty,
          estimatedCost: suggestedOrderQty * p.unitCost,
        };
      });

      const totalOrderCost = restockList.reduce((sum, i) => sum + i.estimatedCost, 0);

      return {
        id: String(Date.now() + 1),
        sender: "remedy",
        tag: `Procurement Draft · ${restockList.length} SKUs`,
        timestamp: stamp,
        restockList,
        text: `Generated a restock order covering ${restockList.length} low/out-of-stock item(s) with an estimated wholesale outlay of ${formatCurrency(totalOrderCost)}.`,
      };
    }

    // 5. Expiry & Valuation Audit (Admin / Staff Only)
    if (
      isStaff &&
      (q.includes("expir") ||
        q.includes("valuation") ||
        q.includes("margin") ||
        q.includes("briefing") ||
        q.includes("audit") ||
        q.includes("value"))
    ) {
      const potentialProfit = metrics.totalRetailValue - metrics.totalCostValue;
      const expNames = metrics.expiringSoon
        .map((p) => `${p.name} (${p.expiryDate})`)
        .join(", ");

      return {
        id: String(Date.now() + 1),
        sender: "remedy",
        tag: "Financial & Batch Intelligence",
        timestamp: stamp,
        text: `${
          isAdmin
            ? `Wholesale inventory value is ${formatCurrency(metrics.totalCostValue)} with projected retail value of ${formatCurrency(metrics.totalRetailValue)} (est. gross margin ${formatCurrency(potentialProfit)}). `
            : `Active catalog holds ${metrics.totalSkus} SKUs with ${metrics.lowStockItems.length} low-stock alerts. `
        }${
          metrics.expiringSoon.length > 0
            ? `Batch watch: ${metrics.expiringSoon.length} SKU(s) expire within 90 days — ${expNames}.`
            : "Zero batches expire within the next 90 days."
        }`,
      };
    }

    // 6. Pending Prescriptions Summary (Staff Only)
    if (q.includes("prescription") || q.includes("pending") || q.includes("queue") || q.includes("rx")) {
      if (!isStaff) {
        return {
          id: String(Date.now() + 1),
          sender: "remedy",
          tag: "Refill Submission",
          timestamp: stamp,
          text: "Use the form on the right to submit your prescription or morning pickup reservation directly to our Uyo pharmacist team.",
        };
      }
      if (metrics.pendingRx.length === 0) {
        return {
          id: String(Date.now() + 1),
          sender: "remedy",
          tag: "Dispensary Queue Clear",
          timestamp: stamp,
          text: "No prescriptions are currently awaiting pharmacist review.",
        };
      }
      const list = metrics.pendingRx
        .map((rx) => `${rx.id}: ${rx.patientName} (${rx.medication} ×${rx.quantity})`)
        .join(" | ");
      return {
        id: String(Date.now() + 1),
        sender: "remedy",
        tag: `Dispensary Queue · ${metrics.pendingRx.length} Pending`,
        timestamp: stamp,
        text: `Pending verification: ${list}. Switch to the Queue tab on the right to approve.`,
      };
    }

    // 7. Specific Product Lookup (Tailored to Role)
    const matched = products.find(
      (p) =>
        q.includes(p.name.toLowerCase()) ||
        q.includes(p.name.split(" ")[0].toLowerCase())
    );

    if (matched) {
      const retailPrice = Math.round(matched.unitCost * 1.35);
      const insight: ProductInsight = {
        name: matched.name,
        stock: matched.stock,
        unitCost: matched.unitCost,
        retailPrice,
        reorderLevel: matched.reorderLevel ?? 15,
        expiryDate: matched.expiryDate,
        category: matched.category,
      };

      if (!isStaff) {
        return {
          id: String(Date.now() + 1),
          sender: "remedy",
          tag: matched.stock > 0 ? "Available in Uyo" : "Currently Out of Stock",
          timestamp: stamp,
          productCard: insight,
          text:
            matched.stock > 0
              ? `Yes, ${matched.name} is in stock at our Uyo branches at ${formatCurrency(retailPrice)} per unit. ${
                  afterHours
                    ? "Our physical counters are currently closed—reserve it on the right for 8:00 AM pickup."
                    : "You can pick it up today or reserve it using the form on the right."
                }`
              : `${matched.name} is currently out of stock. Submit a request on the right and our pharmacist will reach out as soon as it is restocked.`,
        };
      }

      return {
        id: String(Date.now() + 1),
        sender: "remedy",
        tag: matched.stock > 0 ? "Live SKU Intelligence" : "Out of Stock Alert",
        timestamp: stamp,
        productCard: insight,
        text:
          matched.stock > 0
            ? `${matched.name} has ${matched.stock} units on hand (${
                isAdmin ? `wholesale ${formatCurrency(matched.unitCost)}, ` : ""
              }retail ${formatCurrency(retailPrice)}).`
            : `${matched.name} is currently at 0 units.`,
      };
    }

    // 8. Symptom Triage & Home Care
    if (
      q.includes("headache") ||
      q.includes("fever") ||
      q.includes("cold") ||
      q.includes("cough") ||
      q.includes("stomach") ||
      q.includes("migraine") ||
      q.includes("remedy")
    ) {
      return {
        id: String(Date.now() + 1),
        sender: "remedy",
        tag: afterHours ? "After-Hours Home Care Triage" : "Pharmacist Care Protocol",
        timestamp: stamp,
        text: "Recommended conservative care: hydrate steadily with clean water or oral rehydration solution (ORS), rest in a cool dark room, and verify no duplicate paracetamol or NSAID ingredients before dosing. Seek urgent medical evaluation immediately for chest pain, difficulty breathing, stiff neck, or persistent high fever.",
      };
    }

    // 9. Branch Directory
    if (q.includes("branch") || q.includes("location") || q.includes("hours") || q.includes("uyo")) {
      return {
        id: String(Date.now() + 1),
        sender: "remedy",
        tag: "Uyo Branch Directory",
        timestamp: stamp,
        text: "One Stop Pharmacy Uyo Branches: (1) No. 17 Nwaniba Road — 0812 963 1692 | (2) No. 1 Afaha Road, Udo Udoma Avenue — 0903 371 1372. Operating hours: 8:00 AM – 9:00 PM daily.",
      };
    }

    return {
      id: String(Date.now() + 1),
      sender: "remedy",
      tag: isStaff ? "Staff Command Ready" : "Remedy Care Assistant",
      timestamp: stamp,
      text: isStaff
        ? "Ask me to check drug interactions, generate a low-stock purchase order, audit expiring batches, or inspect any medication in your catalog."
        : "Ask me to check if a medication is in stock, compare drug interactions, check Uyo branch hours, or reserve a refill for pickup.",
    };
  };

  const sendPrompt = (text: string) => {
    const clean = text.trim();
    if (!clean) return;

    const userMsg: ChatMessage = {
      id: String(Date.now()),
      sender: "user",
      timestamp: getTimeStamp(),
      text: clean,
    };
    const botMsg = generateRemedyResponse(clean);

    setMessages((prev) => [...prev, userMsg, botMsg]);
    setInput("");
    chatInputRef.current?.focus();
  };

  const handleChatSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    sendPrompt(input);
  };

  const handleQuickInteractionCheck = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!drugA.trim() || !drugB.trim()) return;
    const result = evaluateInteraction(drugA, drugB);
    setMessages((prev) => [
      ...prev,
      {
        id: String(Date.now()),
        sender: "user",
        timestamp: getTimeStamp(),
        text: `Check interaction: ${drugA.trim()} & ${drugB.trim()}`,
      },
      {
        id: String(Date.now() + 1),
        sender: "remedy",
        tag: `Clinical Screening · ${result.severity}`,
        timestamp: getTimeStamp(),
        interactionCard: result,
        text: `${result.summary} ${result.guidance}`,
      },
    ]);
  };

  const handleApproveRx = (id: string) => {
    if (!isStaff) return;
    const updated = prescriptions.map((rx) =>
      rx.id === id ? { ...rx, status: "Verified & Ready" as PrescriptionRecord["status"] } : rx
    );
    setPrescriptions(updated);
    localStorage.setItem(PRESCRIPTIONS_STORAGE_KEY, JSON.stringify(updated));
    setBannerMessage(`Prescription ${id} marked Verified & Ready.`);
  };

  const handlePatientRefill = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!refillPatient.trim() || !refillPhone.trim()) return;

    const now = new Date();
    const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(now.getDate()).padStart(2, "0")} ${String(
      now.getHours()
    ).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

    const newRx: PrescriptionRecord = {
      id: `RX-${Math.floor(4200 + Math.random() * 799)}`,
      submittedAt: stamp,
      patientName: refillPatient.trim(),
      patientPhone: refillPhone.trim(),
      prescriber: isStaff ? "Staff Walk-In / Phone Order" : "Customer Portal",
      medication: refillMed,
      dosageInstructions: "Verify prescription & counseling notes prior to release",
      quantity: Math.max(1, refillQty),
      status: "Pending Review",
      notes:
        refillNotes.trim() ||
        (afterHours ? "After-hours morning reservation" : "Queued via Remedy"),
    };

    try {
      const updated = [newRx, ...prescriptions];
      localStorage.setItem(PRESCRIPTIONS_STORAGE_KEY, JSON.stringify(updated));
      setPrescriptions(updated);
    } catch (error) {
      console.error("Could not queue patient refill:", error);
    }

    setRefillPatient("");
    setRefillPhone("");
    setRefillQty(2);
    setRefillNotes("");
    setBannerMessage(
      isStaff
        ? `Queued ${newRx.id} (${newRx.medication}) to Active Queue.`
        : `Reservation ${newRx.id} sent! Our Uyo pharmacist will confirm your ${newRx.medication} shortly.`
    );
  };

  const activePrompts = !isStaff
    ? PATIENT_PROMPTS
    : mode === "operations"
    ? OPERATIONS_PROMPTS
    : mode === "clinical"
    ? CLINICAL_PROMPTS
    : PATIENT_PROMPTS;

  return (
    <main className="min-h-screen bg-[#f7f7fb] text-[#1D0A35]">
      <div className="flex min-h-screen">
        <Sidebar />

        <section className="min-w-0 flex-1">
          {/* Top Header */}
          <header className="flex h-[76px] items-center justify-between border-b border-gray-200 bg-white px-5 sm:px-8">
            <div>
              <p className="text-xs text-gray-400">
                {isStaff
                  ? "Clinical Triage & Operational Intelligence"
                  : "One Stop Pharmacy · Uyo Patient Care"}
              </p>
              <h2 className="mt-0.5 font-[family-name:var(--font-montserrat)] text-lg font-bold">
                {isStaff ? "Remedy AI Command Center" : "Remedy Care Assistant"}
              </h2>
            </div>

            <div className="flex items-center gap-2.5">
              {/* Role Session Preview Switcher */}
              <div
                title="Switch active signed-in role view"
                className="hidden items-center rounded-full border border-gray-200 bg-gray-100 p-1 md:flex"
              >
                {(
                  [
                    { id: "customer", label: "Customer" },
                    { id: "pharmacist", label: "Pharmacist" },
                    { id: "admin", label: "Manager Admin" },
                  ] as const
                ).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => handleRoleSwitch(r.id)}
                    className={`rounded-full px-3 py-1 font-[family-name:var(--font-montserrat)] text-[10px] font-bold transition ${
                      role === r.id
                        ? "bg-[#1D0A35] text-[#D8B4E2]"
                        : "text-gray-600 hover:text-[#1D0A35]"
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>

              {/* Glowing Pharmacy Status Pill */}
              <button
                type="button"
                onClick={() => setAfterHours((prev) => !prev)}
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                  afterHours
                    ? "border-amber-400/30 bg-[#1D0A35] text-[#D8B4E2]"
                    : "border-green-200 bg-green-50 text-green-800"
                }`}
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    afterHours
                      ? "bg-amber-400 shadow-[0_0_10px_#fbbf24]"
                      : "animate-pulse bg-green-500 shadow-[0_0_10px_#22c55e]"
                  }`}
                />
                <span>{afterHours ? "After-Hours Mode" : "Pharmacy Open"}</span>
              </button>
            </div>
          </header>

          <div className="mx-auto max-w-[1500px] p-5 sm:p-8">
            {/* Mobile Role Bar (visible below md) */}
            <div className="mb-4 flex items-center justify-between rounded-xl border border-gray-200 bg-white px-3 py-2 md:hidden">
              <span className="text-[11px] font-semibold text-gray-500">
                Viewing as:
              </span>
              <div className="flex gap-1">
                {(["customer", "pharmacist", "admin"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => handleRoleSwitch(r)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold capitalize ${
                      role === r
                        ? "bg-[#1D0A35] text-[#D8B4E2]"
                        : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            {/* Staff-Only Operational Telemetry Strip */}
            {isStaff && (
              <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
                {isAdmin && (
                  <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                      Retail Stock Value
                    </p>
                    <p className="mt-1 font-[family-name:var(--font-montserrat)] text-lg font-extrabold text-[#1D0A35] sm:text-xl">
                      {formatCurrency(metrics.totalRetailValue)}
                    </p>
                  </div>
                )}

                <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                    Active Catalog
                  </p>
                  <p className="mt-1 font-[family-name:var(--font-montserrat)] text-lg font-extrabold text-[#1D0A35] sm:text-xl">
                    {metrics.totalSkus} SKUs
                  </p>
                </div>

                <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                    Low / Out of Stock
                  </p>
                  <p className="mt-1 font-[family-name:var(--font-montserrat)] text-lg font-extrabold text-amber-600 sm:text-xl">
                    {metrics.lowStockItems.length + metrics.outOfStockItems.length} Alerts
                  </p>
                </div>

                <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                    Pending Prescriptions
                  </p>
                  <p className="mt-1 font-[family-name:var(--font-montserrat)] text-lg font-extrabold text-purple-700 sm:text-xl">
                    {metrics.pendingRx.length} Queue
                  </p>
                </div>
              </div>
            )}

            {bannerMessage && (
              <div className="mb-6 flex items-center justify-between rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-xs font-medium text-green-800">
                <span>{bannerMessage}</span>
                <button
                  type="button"
                  onClick={() => setBannerMessage("")}
                  className="ml-4 font-semibold text-green-700 hover:underline"
                >
                  Dismiss
                </button>
              </div>
            )}

            <div className="grid gap-6 xl:grid-cols-3">
              {/* MAIN REMEDY CONSOLE */}
              <div className="flex flex-col rounded-2xl bg-[#1D0A35] p-5 text-white shadow-xl sm:p-6 xl:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#D8B4E2]/30 bg-[#D8B4E2]/15 text-[#D8B4E2]">
                      <RemedySparkleIcon className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-[family-name:var(--font-montserrat)] font-bold">
                          {isStaff ? "Remedy Intelligence" : "Remedy"}
                        </h3>
                        <span className="rounded-md bg-[#D8B4E2]/15 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#D8B4E2]">
                          {role}
                        </span>
                      </div>
                      <p className="text-xs text-[#D8B4E2]/70">
                        {afterHours
                          ? "After-Hours Care & Morning Reservation Mode"
                          : "Connected to One Stop Pharmacy · Uyo"}
                      </p>
                    </div>
                  </div>

                  {/* Role-Filtered Mode Pills */}
                  {isStaff ? (
                    <div className="flex rounded-xl border border-white/10 bg-[#11051F]/60 p-1">
                      <button
                        type="button"
                        onClick={() => setMode("clinical")}
                        className={`rounded-lg px-3 py-1 font-[family-name:var(--font-montserrat)] text-[11px] font-bold transition ${
                          mode === "clinical"
                            ? "bg-[#D8B4E2] text-[#1D0A35]"
                            : "text-[#D8B4E2]/75 hover:text-white"
                        }`}
                      >
                        Clinical
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => setMode("operations")}
                          className={`rounded-lg px-3 py-1 font-[family-name:var(--font-montserrat)] text-[11px] font-bold transition ${
                            mode === "operations"
                              ? "bg-[#D8B4E2] text-[#1D0A35]"
                              : "text-[#D8B4E2]/75 hover:text-white"
                          }`}
                        >
                          Operations
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setMode("patient")}
                        className={`rounded-lg px-3 py-1 font-[family-name:var(--font-montserrat)] text-[11px] font-bold transition ${
                          mode === "patient"
                            ? "bg-[#D8B4E2] text-[#1D0A35]"
                            : "text-[#D8B4E2]/75 hover:text-white"
                        }`}
                      >
                        Patient
                      </button>
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-[10px] font-semibold text-[#D8B4E2]">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          afterHours ? "bg-amber-400" : "bg-green-400"
                        }`}
                      />
                      {afterHours ? "AFTER-HOURS" : "LIVE UYO DESK"}
                    </span>
                  )}
                </div>

                {/* MESSAGE STREAM */}
                <div
                  ref={chatScrollRef}
                  className="my-4 h-[390px] space-y-4 overflow-y-auto pr-1"
                >
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        msg.sender === "user" ? "items-end" : "items-start"
                      }`}
                    >
                      {msg.tag && msg.sender === "remedy" && (
                        <span className="mb-1 text-[10px] font-semibold tracking-wider text-[#D8B4E2]/80">
                          {msg.tag.toUpperCase()}
                          {msg.timestamp ? ` · ${msg.timestamp}` : ""}
                        </span>
                      )}

                      <div
                        className={`max-w-[90%] rounded-2xl px-4 py-3 text-xs leading-6 ${
                          msg.sender === "user"
                            ? "bg-purple-600 text-white"
                            : "border border-white/10 bg-white/[0.07] text-purple-50"
                        }`}
                      >
                        <p>{msg.text}</p>

                        {/* Clinical Interaction Card */}
                        {msg.interactionCard && (
                          <div className="mt-3 rounded-xl border border-[#D8B4E2]/25 bg-[#11051F]/80 p-3.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-[family-name:var(--font-montserrat)] text-xs font-bold text-white">
                                {msg.interactionCard.pair}
                              </span>
                              <span
                                className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${
                                  msg.interactionCard.severity === "Major"
                                    ? "bg-red-500/20 text-red-300"
                                    : msg.interactionCard.severity === "Moderate"
                                    ? "bg-amber-500/20 text-amber-300"
                                    : "bg-green-500/20 text-green-300"
                                }`}
                              >
                                {msg.interactionCard.severity.toUpperCase()}
                              </span>
                            </div>
                            <p className="mt-1.5 text-[11px] text-[#D8B4E2]/85">
                              {msg.interactionCard.guidance}
                            </p>
                          </div>
                        )}

                        {/* Product Availability Card (Wholesale Cost Hidden from Customers) */}
                        {msg.productCard && (
                          <div className="mt-3 rounded-xl border border-[#D8B4E2]/25 bg-[#11051F]/80 p-3.5">
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <p className="font-[family-name:var(--font-montserrat)] text-xs font-bold text-white">
                                  {msg.productCard.name}
                                </p>
                                <p className="text-[11px] text-[#D8B4E2]/70">
                                  {formatCurrency(msg.productCard.retailPrice)} / unit
                                  {isAdmin
                                    ? ` · Wholesale ${formatCurrency(msg.productCard.unitCost)}`
                                    : ""}
                                </p>
                              </div>
                              <span
                                className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${
                                  msg.productCard.stock > 0
                                    ? "bg-green-500/20 text-green-300"
                                    : "bg-red-500/20 text-red-300"
                                }`}
                              >
                                {isStaff
                                  ? `${msg.productCard.stock} UNITS`
                                  : msg.productCard.stock > 0
                                  ? "IN STOCK"
                                  : "OUT OF STOCK"}
                              </span>
                            </div>

                            {msg.productCard.stock > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRefillMed(msg.productCard!.name);
                                  setSideTab("refill");
                                }}
                                className="mt-2.5 rounded-lg bg-[#D8B4E2] px-3 py-1.5 font-[family-name:var(--font-montserrat)] text-[10px] font-bold uppercase tracking-wider text-[#1D0A35] transition hover:bg-white"
                              >
                                {isStaff
                                  ? "Select in Queue Form →"
                                  : "Reserve for Pickup →"}
                              </button>
                            )}
                          </div>
                        )}

                        {/* Restock Purchase Order Table (Staff Only) */}
                        {isStaff && msg.restockList && (
                          <div className="mt-3 overflow-hidden rounded-xl border border-[#D8B4E2]/25 bg-[#11051F]/80">
                            <div className="divide-y divide-white/10">
                              {msg.restockList.map((item) => (
                                <div
                                  key={item.name}
                                  className="flex items-center justify-between px-3 py-2 text-[11px]"
                                >
                                  <div>
                                    <p className="font-semibold text-white">{item.name}</p>
                                    <p className="text-[#D8B4E2]/65">
                                      On hand: {item.currentStock} · Order +{item.suggestedOrderQty}
                                    </p>
                                  </div>
                                  {isAdmin && (
                                    <span className="font-mono font-bold text-green-300">
                                      {formatCurrency(item.estimatedCost)}
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* QUICK PROMPTS */}
                <div className="mb-3.5 flex flex-wrap gap-2">
                  {activePrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendPrompt(prompt)}
                      className="rounded-lg border border-white/15 px-3 py-1.5 text-[11px] text-[#D8B4E2]/90 transition hover:bg-white/10 hover:text-white"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>

                {/* CHAT INPUT BAR */}
                <form onSubmit={handleChatSubmit}>
                  <div className="flex items-center rounded-xl bg-white px-3.5 py-2 text-xs text-gray-800">
                    <input
                      ref={chatInputRef}
                      type="text"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      placeholder={
                        isStaff
                          ? "Ask Remedy for drug interactions, restock orders, or SKU levels..."
                          : "Ask Remedy about medication availability, interactions, or Uyo branches..."
                      }
                      className="w-full bg-transparent px-1 py-1.5 text-xs outline-none placeholder:text-gray-400"
                    />
                    <button
                      type="submit"
                      aria-label="Send message"
                      className="ml-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#280E48] text-sm font-bold text-[#D8B4E2] transition hover:bg-[#1D0A35]"
                    >
                      ↑
                    </button>
                  </div>
                </form>
              </div>

              {/* RIGHT-HAND WORKBENCH (Filtered by Role) */}
              <div className="flex flex-col rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-6">
                <div
                  className={`grid rounded-xl bg-gray-100 p-1 text-[11px] font-bold ${
                    isStaff ? "grid-cols-3" : "grid-cols-2"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSideTab("refill")}
                    className={`rounded-lg py-2 font-[family-name:var(--font-montserrat)] transition ${
                      sideTab === "refill"
                        ? "bg-[#1D0A35] text-[#D8B4E2]"
                        : "text-gray-600 hover:text-[#1D0A35]"
                    }`}
                  >
                    {isStaff ? "New Rx" : "Refill / Reserve"}
                  </button>

                  {isStaff && (
                    <button
                      type="button"
                      onClick={() => setSideTab("queue")}
                      className={`rounded-lg py-2 font-[family-name:var(--font-montserrat)] transition ${
                        sideTab === "queue"
                          ? "bg-[#1D0A35] text-[#D8B4E2]"
                          : "text-gray-600 hover:text-[#1D0A35]"
                      }`}
                    >
                      Queue ({metrics.pendingRx.length})
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setSideTab("interactions")}
                    className={`rounded-lg py-2 font-[family-name:var(--font-montserrat)] transition ${
                      sideTab === "interactions"
                        ? "bg-[#1D0A35] text-[#D8B4E2]"
                        : "text-gray-600 hover:text-[#1D0A35]"
                    }`}
                  >
                    Drug Check
                  </button>
                </div>

                {sideTab === "refill" && (
                  <form onSubmit={handlePatientRefill} className="mt-5 space-y-3.5">
                    <div>
                      <h3 className="font-[family-name:var(--font-montserrat)] text-sm font-bold">
                        {afterHours
                          ? "Morning Pickup Reservation"
                          : isStaff
                          ? "Queue Prescription / Refill"
                          : "Request Prescription Refill"}
                      </h3>
                      <p className="mt-0.5 text-xs text-gray-400">
                        Sends directly to our Uyo pharmacist verification desk
                      </p>
                    </div>

                    <label className="block text-xs font-medium text-gray-600">
                      {isStaff ? "Patient Full Name" : "Your Full Name"}
                      <input
                        required
                        value={refillPatient}
                        onChange={(e) => setRefillPatient(e.target.value)}
                        placeholder="e.g. Ubong Essien"
                        className="mt-1 w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm outline-none focus:border-purple-400"
                      />
                    </label>

                    <label className="block text-xs font-medium text-gray-600">
                      Phone / WhatsApp
                      <input
                        required
                        value={refillPhone}
                        onChange={(e) => setRefillPhone(e.target.value)}
                        placeholder="e.g. 0802 555 0199"
                        className="mt-1 w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm outline-none focus:border-purple-400"
                      />
                    </label>

                    <label className="block text-xs font-medium text-gray-600">
                      Medication
                      <select
                        value={refillMed}
                        onChange={(e) => setRefillMed(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm outline-none focus:border-purple-400"
                      >
                        {products.map((p) => (
                          <option key={p.name} value={p.name}>
                            {p.name}{" "}
                            {isStaff
                              ? `(${p.stock} in stock)`
                              : p.stock > 0
                              ? "— In Stock"
                              : "— Out of Stock"}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="grid grid-cols-2 gap-3">
                      <label className="block text-xs font-medium text-gray-600">
                        Packs / Units
                        <input
                          type="number"
                          min={1}
                          required
                          value={refillQty}
                          onChange={(e) => setRefillQty(Number(e.target.value))}
                          className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-purple-400"
                        />
                      </label>

                      <label className="block text-xs font-medium text-gray-600">
                        Branch / Delivery
                        <input
                          value={refillNotes}
                          onChange={(e) => setRefillNotes(e.target.value)}
                          placeholder="Nwaniba / Etoi"
                          className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-purple-400"
                        />
                      </label>
                    </div>

                    <button
                      type="submit"
                      className="w-full rounded-xl bg-[#1D0A35] px-5 py-3 font-[family-name:var(--font-montserrat)] text-xs font-bold uppercase tracking-wider text-[#D8B4E2] transition hover:bg-[#280E48]"
                    >
                      {afterHours ? "Queue Morning Reservation" : "Send to Pharmacist Queue"}
                    </button>
                  </form>
                )}

                {isStaff && sideTab === "queue" && (
                  <div className="mt-5 flex-1 space-y-3 overflow-y-auto">
                    <div>
                      <h3 className="font-[family-name:var(--font-montserrat)] text-sm font-bold">
                        Live Pharmacist Queue
                      </h3>
                      <p className="mt-0.5 text-xs text-gray-400">
                        Verify incoming patient requests in real time
                      </p>
                    </div>

                    {prescriptions.slice(0, 5).map((rx) => (
                      <div
                        key={rx.id}
                        className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-[#1D0A35]">
                            {rx.id}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              rx.status === "Pending Review"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-green-100 text-green-800"
                            }`}
                          >
                            {rx.status}
                          </span>
                        </div>
                        <p className="mt-1 font-semibold text-gray-800">
                          {rx.patientName} · {rx.medication} (×{rx.quantity})
                        </p>
                        <p className="text-[11px] text-gray-500">{rx.patientPhone}</p>
                        {rx.status === "Pending Review" && (
                          <button
                            type="button"
                            onClick={() => handleApproveRx(rx.id)}
                            className="mt-2 rounded-lg bg-[#1D0A35] px-3 py-1 text-[11px] font-semibold text-[#D8B4E2] hover:bg-[#280E48]"
                          >
                            Approve &amp; Mark Ready
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {sideTab === "interactions" && (
                  <form
                    onSubmit={handleQuickInteractionCheck}
                    className="mt-5 space-y-3.5"
                  >
                    <div>
                      <h3 className="font-[family-name:var(--font-montserrat)] text-sm font-bold">
                        Drug Interaction Screener
                      </h3>
                      <p className="mt-0.5 text-xs text-gray-400">
                        Check if two medications can be taken safely together
                      </p>
                    </div>

                    <label className="block text-xs font-medium text-gray-600">
                      Medication 1
                      <input
                        required
                        value={drugA}
                        onChange={(e) => setDrugA(e.target.value)}
                        placeholder="e.g. Ibuprofen"
                        className="mt-1 w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm outline-none focus:border-purple-400"
                      />
                    </label>

                    <label className="block text-xs font-medium text-gray-600">
                      Medication 2 / Substance
                      <input
                        required
                        value={drugB}
                        onChange={(e) => setDrugB(e.target.value)}
                        placeholder="e.g. Warfarin"
                        className="mt-1 w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm outline-none focus:border-purple-400"
                      />
                    </label>

                    <button
                      type="submit"
                      className="w-full rounded-xl bg-[#1D0A35] px-5 py-3 font-[family-name:var(--font-montserrat)] text-xs font-bold uppercase tracking-wider text-[#D8B4E2] transition hover:bg-[#280E48]"
                    >
                      Run Safety Check &rarr;
                    </button>
                  </form>
                )}
              </div>
            </div>

            <footer className="mt-10 border-t border-gray-200 py-5 text-center text-xs text-gray-400">
              Deus Pharmacy Intelligence · A Deus Industries product ·
              Prototype v0.3
            </footer>
          </div>
        </section>
      </div>
    </main>
  );
}