"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { RemedySparkleIcon } from "./RemedyFloatingPanel";

type NavItem = {
  id: "overview" | "inventory" | "expiry" | "sales" | "prescriptions" | "remedy";
  label: string;
  href: string;
};

const NAV_ITEMS: NavItem[] = [
  { id: "overview", label: "Overview", href: "/" },
  { id: "inventory", label: "Inventory", href: "/inventory" },
  { id: "expiry", label: "Expiry Monitoring", href: "/inventory?tab=expiry" },
  { id: "sales", label: "Sales & POS Sync", href: "/sales" },
  { id: "prescriptions", label: "Prescriptions", href: "/prescriptions" },
  { id: "remedy", label: "Remedy AI", href: "/remedy" },
];

function NavIcon({ id }: { id: NavItem["id"] }) {
  switch (id) {
    case "overview":
      return (
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "inventory":
      return (
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
          <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
          <line x1="12" y1="22.08" x2="12" y2="12" />
        </svg>
      );
    case "expiry":
      return (
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <polyline points="12 7 12 12 15 15" />
        </svg>
      );
    case "sales":
      return (
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
          <polyline points="17 6 23 6 23 12" />
        </svg>
      );
    case "prescriptions":
      return (
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="12" y1="18" x2="12" y2="12" />
          <line x1="9" y1="15" x2="15" y2="15" />
        </svg>
      );
    case "remedy":
      return <RemedySparkleIcon className="h-4 w-4 shrink-0" />;
  }
}

export function Sidebar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const sidebarContent = (
    <>
      <div className="border-b border-[#D8B4E2]/15 px-7 py-7">
        <Link
          href="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-3"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#D8B4E2] font-[family-name:var(--font-montserrat)] text-lg font-extrabold text-[#1D0A35]">
            D
          </div>
          <div>
            <h1 className="font-[family-name:var(--font-montserrat)] text-base font-extrabold tracking-wider text-white">
              DEUS
            </h1>
            <p className="text-[9px] font-semibold tracking-[2.5px] text-[#D8B4E2]/80">
              PHARMACY INTELLIGENCE
            </p>
          </div>
        </Link>
      </div>

      <div className="px-5 pt-7">
        <p className="mb-3.5 px-3 font-[family-name:var(--font-montserrat)] text-[10px] font-bold tracking-[2px] text-[#D8B4E2]/55">
          WORKSPACE
        </p>

        <nav className="space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const baseHref = item.href.split("?")[0];
            const isActive =
              item.label !== "Expiry Monitoring" && pathname === baseHref;

            return (
              <Link
                key={item.label}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-4 py-3 text-xs font-medium transition ${
                  isActive
                    ? "bg-[#D8B4E2] font-[family-name:var(--font-montserrat)] font-bold text-[#1D0A35] shadow-lg shadow-black/25"
                    : "text-[#D8B4E2]/75 hover:bg-white/10 hover:text-white"
                }`}
              >
                <NavIcon id={item.id} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="mt-auto p-5">
        <div className="rounded-2xl border border-[#D8B4E2]/15 bg-[#11051F]/50 p-4">
          <div className="mb-2 flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-green-400 shadow-[0_0_8px_#4ade80]" />
            <span className="text-xs font-medium text-green-300">
              System operational
            </span>
          </div>
          <p className="text-[11px] leading-5 text-[#D8B4E2]/55">
            Deus Intelligence Engine
            <br />
            Prototype v0.3 · Uyo Pilot
          </p>
        </div>

        <p className="mt-5 text-center font-[family-name:var(--font-montserrat)] text-[9px] font-semibold tracking-[2px] text-[#D8B4E2]/40">
          POWERED BY DEUS INDUSTRIES
        </p>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile Menu Trigger Pill (visible below lg breakpoint) */}
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        aria-label="Open Workspace Menu"
        className="fixed bottom-5 left-5 z-[9990] flex items-center gap-2 rounded-full border border-[#D8B4E2]/40 bg-[#1D0A35] px-4 py-2.5 font-[family-name:var(--font-montserrat)] text-xs font-bold tracking-wider text-[#D8B4E2] shadow-xl lg:hidden"
      >
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <line x1="3" y1="6" x2="21" y2="6" />
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="18" x2="21" y2="18" />
        </svg>
        <span>MENU</span>
      </button>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[9995] flex lg:hidden">
          <div
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-[#11051F]/70 backdrop-blur-sm"
          />
          <aside className="relative z-10 flex w-[260px] flex-col bg-[#1D0A35] text-white shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close Menu"
              className="absolute right-4 top-6 flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-[#D8B4E2] hover:text-white"
            >
              ✕
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Desktop Fixed Sidebar */}
      <aside className="hidden w-[250px] shrink-0 flex-col bg-[#1D0A35] text-white lg:flex">
        {sidebarContent}
      </aside>
    </>
  );
}