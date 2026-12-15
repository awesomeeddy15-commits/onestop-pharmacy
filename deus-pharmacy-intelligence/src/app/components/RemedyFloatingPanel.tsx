"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { usePathname } from "next/navigation";
import {
  PRESCRIPTIONS_STORAGE_KEY,
  STORAGE_KEY,
  demoPrescriptions,
  demoProducts,
  formatCurrency,
  type PrescriptionRecord,
  type Product,
} from "../lib/demo-data";

type ChatMessage = {
  id: string;
  sender: "remedy" | "user";
  text: string;
  tag?: string;
};

export function RemedySparkleIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 2C12.6 7.8 16.2 11.4 22 12C16.2 12.6 12.6 16.2 12 22C11.4 16.2 7.8 12.6 2 12C7.8 11.4 11.4 7.8 12 2Z" />
    </svg>
  );
}

export function RemedyFloatingPanel() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"chat" | "refill">("chat");
  const [products, setProducts] = useState<Product[]>(demoProducts);
  const [afterHours, setAfterHours] = useState<boolean>(false);
  const [input, setInput] = useState<string>("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      sender: "remedy",
      tag: "One Stop Pharmacy · Uyo",
      text: "Welcome to Remedy, your One Stop Pharmacy care assistant. Ask me to check medication availability, request a prescription refill, or get safe home-care guidance when our Uyo branches are closed.",
    },
  ]);

  const [refillPatient, setRefillPatient] = useState("");
  const [refillPhone, setRefillPhone] = useState("");
  const [refillMed, setRefillMed] = useState(demoProducts[0].name);
  const [refillQty, setRefillQty] = useState(2);
  const [refillBanner, setRefillBanner] = useState("");

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const checkHours = () => {
      const hour = new Date().getHours();
      setAfterHours(hour < 8 || hour >= 21);
    };
    checkHours();

    try {
      const savedProducts = localStorage.getItem(STORAGE_KEY);
      if (savedProducts) {
        const parsed = JSON.parse(savedProducts);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setProducts(parsed);
          setRefillMed(parsed[0].name);
        }
      }
    } catch (error) {
      console.error("Could not load inventory for Remedy:", error);
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && activeTab === "chat") {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isOpen, activeTab]);

  // Hide floating panel on the dedicated /remedy page to avoid duplication
  if (pathname === "/remedy") {
    return null;
  }

  const generateRemedyResponse = (prompt: string, isClosed: boolean): ChatMessage => {
    const q = prompt.toLowerCase();

    const matched = products.find(
      (p) =>
        q.includes(p.name.toLowerCase()) ||
        q.includes(p.name.split(" ")[0].toLowerCase())
    );

    if (matched) {
      const price = Math.round(matched.unitCost * 1.35);
      if (matched.stock > 0) {
        return {
          id: String(Date.now() + 1),
          sender: "remedy",
          tag: isClosed ? "After-Hours Reservation" : "Live Stock Verified",
          text: isClosed
            ? `${matched.name} is in stock (${matched.stock} units available at ~${formatCurrency(price)}/unit). Our Nwaniba Road & Udo Udoma branches are currently closed—switch to the Refill tab above to reserve it for 8:00 AM pickup or dispatch.`
            : `Yes, ${matched.name} is currently available (${matched.stock} units in stock, est. ${formatCurrency(price)}/unit) at our Nwaniba Road & Udo Udoma branches in Uyo.`,
        };
      }
      return {
        id: String(Date.now() + 1),
        sender: "remedy",
        tag: "Out of Stock Alert",
        text: `${matched.name} is currently out of stock. Our pharmacist can source a restock or recommend a generic equivalent—log a request in the Refill tab for a priority callback.`,
      };
    }

    if (
      q.includes("headache") ||
      q.includes("fever") ||
      q.includes("cold") ||
      q.includes("cough") ||
      q.includes("stomach") ||
      q.includes("remedy") ||
      q.includes("closed")
    ) {
      return {
        id: String(Date.now() + 1),
        sender: "remedy",
        tag: isClosed ? "After-Hours Home Guidance" : "Pharmacist Care Triage",
        text: isClosed
          ? "While the pharmacy is closed: stay hydrated with clean water or oral rehydration solution (ORS), rest in a cool room, and avoid combining multiple pain relievers. If you have high persistent fever, chest pain, or difficulty breathing, seek urgent medical care immediately."
          : "For mild symptoms like headache, congestion, or stomach upset, our on-duty pharmacist in Uyo can review your symptoms before dispensing OTC relief.",
      };
    }

    if (q.includes("branch") || q.includes("location") || q.includes("hours") || q.includes("uyo")) {
      return {
        id: String(Date.now() + 1),
        sender: "remedy",
        tag: "Uyo Branches",
        text: "One Stop Pharmacy operates in Uyo at No. 17 Nwaniba Road (0812 963 1692) and No. 1 Afaha Road, Udo Udoma Avenue (0903 371 1372). Standard hours: 8:00 AM – 9:00 PM.",
      };
    }

    return {
      id: String(Date.now() + 1),
      sender: "remedy",
      tag: isClosed ? "After-Hours Assistant" : "Remedy Care Guide",
      text: isClosed
        ? "Our physical counters are currently in After-Hours Mode. I can check live medication availability for morning pickup, queue a prescription refill, or share safe home-care steps until 8:00 AM."
        : "I can check live stock for medications like Paracetamol, Amoxicillin, Metformin, Vitamin C, or Cetirizine, or send a refill straight to our pharmacist queue.",
    };
  };

  const sendPrompt = (text: string) => {
    const clean = text.trim();
    if (!clean) return;

    const userMsg: ChatMessage = {
      id: String(Date.now()),
      sender: "user",
      text: clean,
    };
    const botMsg = generateRemedyResponse(clean, afterHours);

    setMessages((prev) => [...prev, userMsg, botMsg]);
    setInput("");
  };

  const handleChatSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    sendPrompt(input);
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
      prescriber: "Remedy Quick Panel",
      medication: refillMed,
      dosageInstructions: "Refill / reservation request — verify Rx on file",
      quantity: Math.max(1, refillQty),
      status: "Pending Review",
      notes: afterHours ? "Submitted after-hours for morning pickup" : "Submitted via Remedy Floating Panel",
    };

    try {
      const existingRaw = localStorage.getItem(PRESCRIPTIONS_STORAGE_KEY);
      const existing: PrescriptionRecord[] = existingRaw
        ? JSON.parse(existingRaw)
        : demoPrescriptions;
      localStorage.setItem(
        PRESCRIPTIONS_STORAGE_KEY,
        JSON.stringify([newRx, ...existing])
      );
    } catch (error) {
      console.error("Could not queue patient refill:", error);
    }

    setRefillPatient("");
    setRefillPhone("");
    setRefillQty(2);
    setRefillBanner(`Queued ${newRx.id} to Prescriptions!`);
  };

  return (
    <>
      {/* Draw-Up Floating Panel */}
      <div
        aria-hidden={!isOpen}
        className={`fixed bottom-[84px] right-5 z-[9998] flex h-[500px] max-h-[calc(100vh-120px)] w-[370px] max-w-[calc(100vw-32px)] flex-col overflow-hidden rounded-[22px] border border-[#D8B4E2]/30 bg-[#1D0A35] text-white shadow-[0_24px_60px_rgba(0,0,0,0.6)] transition-all duration-300 ease-out ${
          isOpen
            ? "pointer-events-auto translate-y-0 scale-100 opacity-100"
            : "pointer-events-none translate-y-4 scale-95 opacity-0"
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#D8B4E2]/15 bg-[#11051F]/60 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#D8B4E2]/30 bg-[#D8B4E2]/15 text-[#D8B4E2]">
              <RemedySparkleIcon className="h-4 w-4" />
            </div>
            <div>
              <h4 className="font-[family-name:var(--font-heading)] text-sm font-extrabold tracking-tight text-white">
                Remedy
              </h4>
              <p className="text-[11px] text-[#D8B4E2]/75">
                {afterHours ? "After-Hours Care Mode" : "Live Inventory Connected"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAfterHours((prev) => !prev)}
              title="Toggle Open / After-Hours Simulation"
              className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-wider transition ${
                afterHours
                  ? "border-amber-400/40 bg-amber-400/15 text-amber-300"
                  : "border-green-400/40 bg-green-400/15 text-green-300"
              }`}
            >
              {afterHours ? "SHOP CLOSED" : "SHOP OPEN"}
            </button>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Minimize Remedy"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-[#D8B4E2]/10 text-[#D8B4E2] transition hover:bg-[#D8B4E2]/20 hover:text-white"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Mode Switcher Tabs (Chat vs Quick Refill) */}
        <div className="grid grid-cols-2 border-b border-[#D8B4E2]/15 bg-[#11051F]/35 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab("chat")}
            className={`rounded-lg py-1.5 font-[family-name:var(--font-heading)] text-[11px] uppercase tracking-wider transition ${
              activeTab === "chat"
                ? "bg-[#D8B4E2] text-[#1D0A35]"
                : "text-[#D8B4E2]/75 hover:text-white"
            }`}
          >
            Ask Remedy
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("refill")}
            className={`rounded-lg py-1.5 font-[family-name:var(--font-heading)] text-[11px] uppercase tracking-wider transition ${
              activeTab === "refill"
                ? "bg-[#D8B4E2] text-[#1D0A35]"
                : "text-[#D8B4E2]/75 hover:text-white"
            }`}
          >
            Queue Refill
          </button>
        </div>

        {activeTab === "chat" ? (
          <>
            {/* Chat Messages */}
            <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs leading-relaxed">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.sender === "user" ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 ${
                      msg.sender === "user"
                        ? "rounded-br-sm bg-purple-600 font-medium text-white"
                        : "rounded-bl-sm border border-[#D8B4E2]/20 bg-white/[0.06] text-purple-50"
                    }`}
                  >
                    {msg.tag && msg.sender === "remedy" && (
                      <span className="mb-1 block font-mono text-[9px] font-bold uppercase tracking-widest text-[#D8B4E2]">
                        {msg.tag}
                      </span>
                    )}
                    {msg.text}
                  </div>
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>

            {/* Quick Prompt Chips */}
            <div className="flex gap-1.5 overflow-x-auto border-t border-[#D8B4E2]/15 px-3.5 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {[
                "Do you have Amoxicillin 500mg in stock?",
                "Safe home remedy for mild headache & fever?",
                "Where are your Uyo branches located?",
              ].map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendPrompt(prompt)}
                  className="shrink-0 whitespace-nowrap rounded-full border border-[#D8B4E2]/30 bg-[#D8B4E2]/10 px-3 py-1 text-[11px] text-[#D8B4E2] transition hover:bg-[#D8B4E2]/20"
                >
                  {prompt}
                </button>
              ))}
            </div>

            {/* Input Bar */}
            <form
              onSubmit={handleChatSubmit}
              className="flex items-center gap-2 border-t border-[#D8B4E2]/15 bg-[#11051F]/50 px-3.5 py-2.5"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask Remedy about stock, refills, or care..."
                className="flex-1 rounded-full border border-[#D8B4E2]/25 bg-white/[0.07] px-3.5 py-2 text-xs text-white outline-none placeholder:text-[#D8B4E2]/50 focus:border-[#D8B4E2]"
              />
              <button
                type="submit"
                aria-label="Send"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#D8B4E2] text-[#1D0A35] transition hover:bg-white"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="22" y1="2" x2="11" y2="13" />
                  <polygon points="22 2 15 22 11 13 2 9 22 2" />
                </svg>
              </button>
            </form>
          </>
        ) : (
          /* Quick Refill / Morning Reservation Tab */
          <form
            onSubmit={handlePatientRefill}
            className="flex-1 space-y-3 overflow-y-auto p-4 text-xs"
          >
            {refillBanner && (
              <div className="rounded-xl border border-green-400/30 bg-green-500/15 px-3 py-2 text-[11px] text-green-200">
                {refillBanner}
              </div>
            )}

            <label className="block text-[#D8B4E2]">
              Patient Name
              <input
                required
                value={refillPatient}
                onChange={(e) => setRefillPatient(e.target.value)}
                placeholder="e.g. Ubong Essien"
                className="mt-1 w-full rounded-xl border border-[#D8B4E2]/25 bg-white/[0.07] px-3 py-2 text-xs text-white outline-none focus:border-[#D8B4E2]"
              />
            </label>

            <label className="block text-[#D8B4E2]">
              Phone / WhatsApp
              <input
                required
                value={refillPhone}
                onChange={(e) => setRefillPhone(e.target.value)}
                placeholder="e.g. 0802 555 0199"
                className="mt-1 w-full rounded-xl border border-[#D8B4E2]/25 bg-white/[0.07] px-3 py-2 text-xs text-white outline-none focus:border-[#D8B4E2]"
              />
            </label>

            <label className="block text-[#D8B4E2]">
              Medication
              <select
                value={refillMed}
                onChange={(e) => setRefillMed(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D8B4E2]/25 bg-[#280E48] px-3 py-2 text-xs text-white outline-none focus:border-[#D8B4E2]"
              >
                {products.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-[#D8B4E2]">
              Packs / Units
              <input
                type="number"
                min={1}
                required
                value={refillQty}
                onChange={(e) => setRefillQty(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-[#D8B4E2]/25 bg-white/[0.07] px-3 py-2 text-xs text-white outline-none focus:border-[#D8B4E2]"
              />
            </label>

            <button
              type="submit"
              className="w-full rounded-full bg-[#D8B4E2] py-2.5 font-[family-name:var(--font-heading)] text-xs font-bold uppercase tracking-wider text-[#1D0A35] transition hover:bg-white"
            >
              {afterHours ? "Queue Morning Reservation" : "Send to Pharmacist Queue"}
            </button>
          </form>
        )}
      </div>

      {/* Floating Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label="Toggle Remedy AI"
        title="Ask Remedy AI"
        className="fixed bottom-5 right-5 z-[9999] flex h-12 w-12 items-center justify-center rounded-full border-[1.5px] border-[#D8B4E2]/60 bg-[#280E48] text-[#D8B4E2] shadow-[0_12px_32px_rgba(0,0,0,0.45)] transition-transform duration-200 hover:scale-105 hover:bg-[#1D0A35]"
      >
        {isOpen ? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        ) : (
          <RemedySparkleIcon className="h-5 w-5" />
        )}
      </button>
    </>
  );
}