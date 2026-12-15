"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Sidebar } from "./components/Sidebar";
import {
  STORAGE_KEY,
  daysUntil,
  demoProducts,
  formatCurrency,
  getStockStatus,
  type Product,
} from "./lib/demo-data";

export default function Home() {
  const [products, setProducts] = useState<Product[]>(demoProducts);
  const [formattedDate, setFormattedDate] = useState<string>("");
  const [today, setToday] = useState<Date | null>(null);
  const [aiQuestion, setAiQuestion] = useState<string>("");
  const [aiReply, setAiReply] = useState<string>(
    "Hello! I'm Remedy, your pharmacy intelligence assistant. Ask me about low stock, upcoming expiries, or total stock valuation."
  );

  useEffect(() => {
    const now = new Date();
    setToday(now);
    setFormattedDate(
      now.toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    );

    try {
      const savedProducts = localStorage.getItem(STORAGE_KEY);
      if (savedProducts) {
        const parsed = JSON.parse(savedProducts);
        if (Array.isArray(parsed)) {
          setProducts(parsed);
        }
      }
    } catch (error) {
      console.error("Could not load dashboard inventory:", error);
    }
  }, []);

  const inventory = useMemo(
    () =>
      products.map((product) => ({
        name: product.name,
        category: product.category,
        stock: product.stock,
        status: getStockStatus(product),
      })),
    [products]
  );

  const expiringProducts = useMemo(
    () =>
      products.filter((product) => {
        const days = daysUntil(product.expiryDate, today);
        return days !== null && days >= 0 && days <= 90;
      }),
    [products, today]
  );

  const expiredProducts = useMemo(
    () =>
      products.filter((product) => {
        const days = daysUntil(product.expiryDate, today);
        return days !== null && days < 0;
      }),
    [products, today]
  );

  const lowStockProducts = useMemo(
    () => products.filter((product) => product.stock <= product.reorderLevel),
    [products]
  );

  const criticalProducts = useMemo(
    () =>
      products.filter(
        (product) => product.stock <= product.reorderLevel * 0.5
      ),
    [products]
  );

  const totalInventoryValue = useMemo(
    () =>
      products.reduce(
        (total, product) => total + product.stock * product.unitCost,
        0
      ),
    [products]
  );

  const answerInventoryQuery = (rawPrompt: string) => {
    const query = rawPrompt.trim();
    if (!query) return;

    const q = query.toLowerCase();

    if (q.includes("low") || q.includes("restock") || q.includes("critical")) {
      if (lowStockProducts.length === 0) {
        setAiReply("All products are currently above their reorder levels.");
      } else {
        const summary = lowStockProducts
          .map(
            (p) =>
              `${p.name} (${p.stock} left, reorder at ${p.reorderLevel})`
          )
          .join("; ");
        setAiReply(
          `${lowStockProducts.length} item(s) need restocking: ${summary}.`
        );
      }
      return;
    }

    if (q.includes("expir") || q.includes("90 days")) {
      if (expiringProducts.length === 0 && expiredProducts.length === 0) {
        setAiReply("No products are expired or expiring within the next 90 days.");
      } else {
        const list = expiringProducts
          .map((p) => `${p.name} (${daysUntil(p.expiryDate, today)} days left)`)
          .join("; ");
        setAiReply(
          expiringProducts.length > 0
            ? `${expiringProducts.length} product(s) expire within 90 days: ${list}.`
            : `${expiredProducts.length} product(s) have already passed their expiry date.`
        );
      }
      return;
    }

    if (q.includes("value") || q.includes("worth") || q.includes("cost")) {
      setAiReply(
        `Your current stock across ${products.length} SKUs is valued at ${formatCurrency(totalInventoryValue)} at purchase cost.`
      );
      return;
    }

    const matchedProduct = products.find((p) =>
      q.includes(p.name.toLowerCase())
    );
    if (matchedProduct) {
      setAiReply(
        `${matchedProduct.name} (${matchedProduct.category}): ${matchedProduct.stock} units in stock (${getStockStatus(matchedProduct)}), unit cost ${formatCurrency(matchedProduct.unitCost)}, expires ${matchedProduct.expiryDate}.`
      );
      return;
    }

    setAiReply(
      `Snapshot: ${products.length} total SKUs valued at ${formatCurrency(totalInventoryValue)}. ${lowStockProducts.length} low-stock items and ${expiringProducts.length} expiring within 90 days.`
    );
  };

  const handleAiSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!aiQuestion.trim()) return;
    answerInventoryQuery(aiQuestion);
    setAiQuestion("");
  };

  const stats = [
    {
      label: "Total Products",
      value: products.length.toLocaleString(),
      change: "Products in current inventory",
      icon: "▦",
    },
    {
      label: "Inventory Value",
      value: formatCurrency(totalInventoryValue),
      change: "Estimated stock cost value",
      icon: "◈",
    },
    {
      label: "Low Stock Items",
      value: lowStockProducts.length.toString(),
      change: "At or below reorder level",
      icon: "⚠",
    },
    {
      label: "Expiring Soon",
      value: expiringProducts.length.toString().padStart(2, "0"),
      change: "Within the next 90 days",
      icon: "◷",
    },
  ];

  const activities = [
    {
      title: "Inventory monitoring active",
      detail: `Tracking ${products.length} registered SKUs`,
      time: "Live",
      icon: "↻",
    },
    {
      title: "Stock levels monitored",
      detail: `${lowStockProducts.length} products require stock monitoring`,
      time: "Live",
      icon: "!",
    },
    {
      title: "Expiry monitoring active",
      detail: `${expiringProducts.length} products approaching expiry`,
      time: "Live",
      icon: "◷",
    },
  ];

  return (
    <main className="min-h-screen bg-[#f7f7fb] text-[#252238]">
      <div className="flex min-h-screen">
        <Sidebar />

        <section className="min-w-0 flex-1">
          {/* TOP BAR */}
          <header className="flex h-[76px] items-center justify-between border-b border-gray-200 bg-white px-5 sm:px-8">
            <div>
              <p className="text-xs text-gray-400">Workspace / Overview</p>
              <h2 className="mt-1 text-lg font-semibold">Dashboard</h2>
            </div>

            <div className="flex items-center gap-4">
              <Link
                href="/inventory?tab=expiry"
                className="relative rounded-xl border border-gray-200 p-2.5 text-gray-500 hover:bg-gray-50"
                title="View alerts"
              >
                ♧
                {(lowStockProducts.length > 0 ||
                  expiringProducts.length > 0) && (
                  <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-red-500" />
                )}
              </Link>

              <div className="flex items-center gap-3">
                <div className="hidden text-right sm:block">
                  <p className="text-sm font-semibold">Administrator</p>
                  <p className="text-xs text-gray-400">One Stop Pharmacy</p>
                </div>

                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-purple-100 font-semibold text-purple-700">
                  A
                </div>
              </div>
            </div>
          </header>

          {/* DASHBOARD BODY */}
          <div className="mx-auto max-w-[1500px] p-5 sm:p-8">
            {/* WELCOME */}
            <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <p className="min-h-[20px] text-sm text-gray-500">
                  {formattedDate}
                </p>

                <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
                  Good afternoon.
                </h1>

                <p className="mt-2 text-sm text-gray-500">
                  Here&apos;s what&apos;s happening across your pharmacy today.
                </p>
              </div>

              <Link
                href="/inventory?add=1"
                className="inline-flex items-center justify-center rounded-xl bg-[#6d43bd] px-5 py-3 text-sm font-medium text-white shadow-lg shadow-purple-200 transition hover:bg-[#59349e]"
              >
                + Add product
              </Link>
            </div>

            {/* STAT CARDS */}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {stats.map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-gray-500">{stat.label}</p>
                    <span className="text-xl text-purple-600">{stat.icon}</span>
                  </div>

                  <h3 className="mt-5 text-3xl font-bold tracking-tight">
                    {stat.value}
                  </h3>

                  <p className="mt-2 text-xs text-gray-400">{stat.change}</p>
                </div>
              ))}
            </div>

            {/* MIDDLE SECTION */}
            <div className="mt-6 grid gap-6 xl:grid-cols-3">
              {/* INVENTORY TABLE */}
              <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm xl:col-span-2">
                <div className="mb-6 flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold">Inventory intelligence</h3>
                    <p className="mt-1 text-xs text-gray-400">
                      Current stock overview
                    </p>
                  </div>

                  <Link
                    href="/inventory"
                    className="text-xs font-medium text-purple-600 hover:underline"
                  >
                    View inventory →
                  </Link>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-gray-100 text-xs text-gray-400">
                        <th className="pb-4 font-medium">PRODUCT</th>
                        <th className="pb-4 font-medium">CATEGORY</th>
                        <th className="pb-4 font-medium">STOCK</th>
                        <th className="pb-4 font-medium">STATUS</th>
                      </tr>
                    </thead>

                    <tbody>
                      {inventory.map((item) => (
                        <tr
                          key={item.name}
                          className="border-b border-gray-50 last:border-0"
                        >
                          <td className="py-4 font-medium">{item.name}</td>
                          <td className="py-4 text-gray-500">
                            {item.category}
                          </td>
                          <td className="py-4">{item.stock}</td>
                          <td className="py-4">
                            <span
                              className={`rounded-full px-3 py-1 text-[11px] font-medium ${
                                item.status === "Healthy"
                                  ? "bg-green-50 text-green-700"
                                  : item.status === "Low stock"
                                    ? "bg-orange-50 text-orange-700"
                                    : "bg-red-50 text-red-700"
                              }`}
                            >
                              {item.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* INTERACTIVE REMEDY AI ASSISTANT */}
              <div className="flex flex-col rounded-2xl bg-[#211638] p-6 text-white shadow-lg">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-400/20 text-xl text-purple-200">
                    ✦
                  </div>

                  <div>
                    <h3 className="font-semibold">Remedy</h3>
                    <p className="text-xs text-purple-200/60">
                      Pharmacy intelligence assistant
                    </p>
                  </div>

                  <span className="ml-auto h-2 w-2 rounded-full bg-green-400" />
                </div>

                <div className="mt-6 rounded-xl border border-white/10 bg-white/[0.06] p-4">
                  <p className="text-xs leading-6 text-purple-100/90">
                    {aiReply}
                  </p>
                </div>

                <div className="mt-5 space-y-2.5">
                  <p className="text-[10px] font-semibold tracking-[2px] text-purple-300/60">
                    TRY ASKING
                  </p>

                  {[
                    "Which products are running low?",
                    "What expires within 90 days?",
                    "What is our inventory value?",
                  ].map((question) => (
                    <button
                      key={question}
                      type="button"
                      onClick={() => answerInventoryQuery(question)}
                      className="block w-full rounded-lg border border-white/10 px-3 py-2.5 text-left text-xs text-purple-100/80 transition hover:bg-white/10 hover:text-white"
                    >
                      {question}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleAiSubmit} className="mt-auto pt-6">
                  <div className="flex items-center rounded-xl bg-white px-3 py-2 text-xs text-gray-800">
                    <input
                      type="text"
                      value={aiQuestion}
                      onChange={(e) => setAiQuestion(e.target.value)}
                      placeholder="Ask Remedy about stock..."
                      className="w-full bg-transparent px-1 py-1 text-xs outline-none placeholder:text-gray-400"
                    />
                    <button
                      type="submit"
                      className="ml-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#6d43bd] text-sm font-bold text-white hover:bg-[#59349e]"
                      aria-label="Send question"
                    >
                      ↑
                    </button>
                  </div>

                  <p className="mt-3 text-center text-[10px] text-purple-200/40">
                    Remedy Intelligence · Prototype v0.2
                  </p>
                </form>
              </div>
            </div>

            {/* BOTTOM SECTION */}
            <div className="mt-6 grid gap-6 xl:grid-cols-2">
              {/* ALERTS */}
              <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                <div className="mb-5">
                  <h3 className="font-semibold">Attention required</h3>
                  <p className="mt-1 text-xs text-gray-400">
                    Issues that may require your attention
                  </p>
                </div>

                <div className="space-y-4">
                  {criticalProducts.length > 0 && (
                    <div className="flex items-center gap-3 rounded-xl bg-red-50 p-4">
                      <span className="text-xl text-red-500">!</span>
                      <div>
                        <p className="text-sm font-medium">
                          Critical stock level
                        </p>
                        <p className="mt-1 text-xs text-gray-500">
                          {criticalProducts
                            .map(
                              (product) =>
                                `${product.name} · ${product.stock} units`
                            )
                            .join(", ")}
                        </p>
                      </div>
                      <span className="ml-auto text-xs font-medium text-red-600">
                        Critical
                      </span>
                    </div>
                  )}

                  {lowStockProducts.length > 0 &&
                    criticalProducts.length === 0 && (
                      <div className="flex items-center gap-3 rounded-xl bg-orange-50 p-4">
                        <span className="text-xl text-orange-500">!</span>
                        <div>
                          <p className="text-sm font-medium">
                            Low stock warning
                          </p>
                          <p className="mt-1 text-xs text-gray-500">
                            {lowStockProducts.length} products are at or below
                            reorder level.
                          </p>
                        </div>
                        <span className="ml-auto text-xs font-medium text-orange-600">
                          Review
                        </span>
                      </div>
                    )}

                  {expiringProducts.length > 0 && (
                    <div className="flex items-center gap-3 rounded-xl bg-orange-50 p-4">
                      <span className="text-xl text-orange-500">◷</span>
                      <div>
                        <p className="text-sm font-medium">
                          Expiry approaching
                        </p>
                        <p className="mt-1 text-xs text-gray-500">
                          {expiringProducts.length} products require expiry
                          review.
                        </p>
                      </div>
                      <Link
                        href="/inventory?tab=expiry"
                        className="ml-auto text-xs font-medium text-orange-600 hover:underline"
                      >
                        Review
                      </Link>
                    </div>
                  )}

                  {criticalProducts.length === 0 &&
                    lowStockProducts.length === 0 &&
                    expiringProducts.length === 0 && (
                      <div className="rounded-xl bg-green-50 p-4 text-sm text-green-700">
                        No immediate inventory risks detected.
                      </div>
                    )}
                </div>
              </div>

              {/* ACTIVITY */}
              <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                <div className="mb-5">
                  <h3 className="font-semibold">Recent activity</h3>
                  <p className="mt-1 text-xs text-gray-400">
                    Inventory monitoring status
                  </p>
                </div>

                <div className="space-y-5">
                  {activities.map((activity) => (
                    <div
                      key={activity.title}
                      className="flex items-start gap-3"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-purple-50 font-semibold text-purple-600">
                        {activity.icon}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{activity.title}</p>
                        <p className="mt-1 text-xs text-gray-500">
                          {activity.detail}
                        </p>
                      </div>

                      <p className="shrink-0 text-[10px] text-gray-400">
                        {activity.time}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <footer className="mt-10 border-t border-gray-200 py-5 text-center text-xs text-gray-400">
              Deus Pharmacy Intelligence · A Deus Industries product · Prototype
              v0.2
            </footer>
          </div>
        </section>
      </div>
    </main>
  );
}