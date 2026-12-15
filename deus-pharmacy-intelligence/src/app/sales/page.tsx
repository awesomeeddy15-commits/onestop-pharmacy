"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { Sidebar } from "../components/Sidebar";
import {
  SALES_STORAGE_KEY,
  STORAGE_KEY,
  demoProducts,
  demoSales,
  formatCurrency,
  type Product,
  type SaleRecord,
} from "../lib/demo-data";

const parseCsvLine = (line: string): string[] => {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
};

export default function SalesPage() {
  const [products, setProducts] = useState<Product[]>(demoProducts);
  const [sales, setSales] = useState<SaleRecord[]>(demoSales);
  const [storageReady, setStorageReady] = useState(false);

  const [selectedProduct, setSelectedProduct] = useState<string>("");
  const [quantity, setQuantity] = useState<number>(1);
  const [unitPrice, setUnitPrice] = useState<number>(0);
  const [customerName, setCustomerName] = useState<string>("Walk-in Patient");
  const [syncMessage, setSyncMessage] = useState<string>("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const savedProducts = localStorage.getItem(STORAGE_KEY);
      if (savedProducts) {
        const parsed = JSON.parse(savedProducts);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setProducts(parsed);
          setSelectedProduct(parsed[0].name);
          setUnitPrice(Math.round(parsed[0].unitCost * 1.35));
        }
      } else if (demoProducts.length > 0) {
        setSelectedProduct(demoProducts[0].name);
        setUnitPrice(Math.round(demoProducts[0].unitCost * 1.35));
      }

      const savedSales = localStorage.getItem(SALES_STORAGE_KEY);
      if (savedSales) {
        const parsedSales = JSON.parse(savedSales);
        if (Array.isArray(parsedSales)) {
          setSales(parsedSales);
        }
      }
    } catch (error) {
      console.error("Could not load sales or inventory:", error);
    } finally {
      setStorageReady(true);
    }
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(products));
      localStorage.setItem(SALES_STORAGE_KEY, JSON.stringify(sales));
    } catch (error) {
      console.error("Could not persist sales or inventory:", error);
    }
  }, [products, sales, storageReady]);

  const handleProductChange = (name: string) => {
    setSelectedProduct(name);
    const found = products.find((p) => p.name === name);
    if (found) {
      setUnitPrice(Math.round(found.unitCost * 1.35));
    }
  };

  const totalRevenue = useMemo(
    () => sales.reduce((sum, s) => sum + s.totalAmount, 0),
    [sales]
  );

  const totalUnitsSold = useMemo(
    () =>
      sales.reduce(
        (sum, s) =>
          sum + s.items.reduce((itemSum, item) => itemSum + item.quantity, 0),
        0
      ),
    [sales]
  );

  const retailManCount = useMemo(
    () => sales.filter((s) => s.channel === "RetailMan Sync").length,
    [sales]
  );

  const handleRecordSale = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const target = products.find((p) => p.name === selectedProduct);
    if (!target) {
      alert("Select a valid product.");
      return;
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      alert("Quantity must be at least 1.");
      return;
    }
    if (quantity > target.stock) {
      alert(`Insufficient stock. Only ${target.stock} units available.`);
      return;
    }
    if (unitPrice < 0) {
      alert("Selling price cannot be negative.");
      return;
    }

    const now = new Date();
    const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(now.getDate()).padStart(2, "0")} ${String(
      now.getHours()
    ).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

    const newSale: SaleRecord = {
      id: `POS-${Math.floor(1000 + Math.random() * 9000)}`,
      timestamp: stamp,
      channel: "Counter POS",
      customerName: customerName.trim() || "Walk-in Patient",
      items: [
        {
          productName: target.name,
          quantity,
          unitPrice,
        },
      ],
      totalAmount: quantity * unitPrice,
    };

    setProducts((current) =>
      current.map((p) =>
        p.name === target.name ? { ...p, stock: p.stock - quantity } : p
      )
    );
    setSales((current) => [newSale, ...current]);
    setQuantity(1);
    setSyncMessage(
      `Sale ${newSale.id} recorded — deducted ${quantity} unit(s) of ${target.name} from live inventory.`
    );
  };

  const downloadRetailManTemplate = () => {
    const csv =
      "receiptId,timestamp,customerName,productName,quantity,unitPrice\n" +
      "RM-2001,2026-12-13 15:20,Walk-in Patient,Paracetamol 500mg,10,50\n" +
      "RM-2002,2026-12-13 15:45,Chinedu Okafor,Cetirizine 10mg,3,120";

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "retailman-pos-export-sample.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleRetailManImport = async (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const lines = text.trim().split(/\r?\n/);
      if (lines.length < 2) {
        alert("The RetailMan CSV file is empty.");
        return;
      }

      const headers = parseCsvLine(lines[0]);
      const required = [
        "receiptId",
        "timestamp",
        "customerName",
        "productName",
        "quantity",
        "unitPrice",
      ];

      if (!required.every((h) => headers.includes(h))) {
        alert(
          "RetailMan CSV must include columns: receiptId, timestamp, customerName, productName, quantity, unitPrice"
        );
        return;
      }

      const idx = (name: string) => headers.indexOf(name);
      const updatedProducts = products.map((p) => ({ ...p }));
      const importedSales: SaleRecord[] = [];
      let skipped = 0;

      for (const line of lines.slice(1)) {
        if (!line.trim()) continue;
        const vals = parseCsvLine(line);
        const receiptId = vals[idx("receiptId")];
        const timestamp = vals[idx("timestamp")];
        const customer = vals[idx("customerName")] || "Walk-in Patient";
        const productName = vals[idx("productName")];
        const qty = Number(vals[idx("quantity")]);
        const price = Number(vals[idx("unitPrice")]);

        const prodIndex = updatedProducts.findIndex(
          (p) => p.name.toLowerCase() === productName.toLowerCase()
        );

        if (prodIndex === -1 || !Number.isFinite(qty) || qty <= 0) {
          skipped++;
          continue;
        }

        updatedProducts[prodIndex].stock = Math.max(
          0,
          updatedProducts[prodIndex].stock - qty
        );

        importedSales.push({
          id: receiptId || `RM-${Math.floor(1000 + Math.random() * 9000)}`,
          timestamp: timestamp || "Synced today",
          channel: "RetailMan Sync",
          customerName: customer,
          items: [
            {
              productName: updatedProducts[prodIndex].name,
              quantity: qty,
              unitPrice: Number.isFinite(price) ? price : 0,
            },
          ],
          totalAmount: qty * (Number.isFinite(price) ? price : 0),
        });
      }

      setProducts(updatedProducts);
      setSales((current) => [...importedSales, ...current]);
      setSyncMessage(
        `RetailMan POS sync complete: ${importedSales.length} receipt(s) synced and stock deducted${
          skipped > 0 ? ` (${skipped} unmatched row(s) skipped)` : ""
        }.`
      );
    } catch {
      alert("Unable to parse the RetailMan POS CSV file.");
    } finally {
      event.target.value = "";
    }
  };

  return (
    <main className="min-h-screen bg-[#f7f7fb] text-[#252238]">
      <div className="flex min-h-screen">
        <Sidebar />

        <section className="min-w-0 flex-1">
          <header className="flex h-[76px] items-center justify-between border-b border-gray-200 bg-white px-5 sm:px-8">
            <div>
              <p className="text-xs text-gray-400">Workspace / Sales & POS</p>
              <h2 className="mt-1 text-lg font-semibold">
                Sales & RetailMan POS Sync
              </h2>
            </div>

            <div className="flex items-center gap-3">
              <span className="hidden rounded-full bg-green-50 px-3 py-1.5 text-xs font-medium text-green-700 sm:inline-block">
                POS BRIDGE READY
              </span>
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-purple-100 font-semibold text-purple-700">
                A
              </div>
            </div>
          </header>

          <div className="mx-auto max-w-[1500px] p-5 sm:p-8">
            {/* INTRO & RETAILMAN SYNC ACTIONS */}
            <div className="mb-8 flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div>
                <p className="text-sm text-gray-500">
                  Omnichannel counter & POS ledger
                </p>
                <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
                  Sales & POS Sync.
                </h1>
                <p className="mt-2 text-sm text-gray-500">
                  Record counter sales or ingest RetailMan POS exports to
                  auto-deduct live pharmacy stock.
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleRetailManImport}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={downloadRetailManTemplate}
                  className="rounded-xl border border-gray-200 bg-white px-4 py-3 text-xs font-medium text-gray-700 hover:bg-gray-50"
                >
                  Sample RetailMan CSV
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-xl bg-[#6d43bd] px-5 py-3 text-sm font-medium text-white shadow-lg shadow-purple-200 transition hover:bg-[#59349e]"
                >
                  ↻ Sync RetailMan CSV
                </button>
              </div>
            </div>

            {syncMessage && (
              <div className="mb-6 flex items-center justify-between rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-xs font-medium text-green-800">
                <span>{syncMessage}</span>
                <button
                  type="button"
                  onClick={() => setSyncMessage("")}
                  className="ml-4 text-green-700 hover:underline"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* KPI SUMMARY */}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                {
                  label: "Recorded Revenue",
                  value: formatCurrency(totalRevenue),
                  note: "Counter + RetailMan synced",
                },
                {
                  label: "Total Receipts",
                  value: sales.length,
                  note: "Completed transactions",
                },
                {
                  label: "Units Dispensed",
                  value: totalUnitsSold,
                  note: "Auto-deducted from stock",
                },
                {
                  label: "RetailMan Synced",
                  value: retailManCount,
                  note: "Imported POS receipts",
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm"
                >
                  <p className="text-sm text-gray-500">{stat.label}</p>
                  <h3 className="mt-5 text-2xl font-bold">{stat.value}</h3>
                  <p className="mt-2 text-xs text-gray-400">{stat.note}</p>
                </div>
              ))}
            </div>

            {/* QUICK COUNTER SALE + TRANSACTION LOG */}
            <div className="mt-6 grid gap-6 xl:grid-cols-3">
              {/* QUICK COUNTER DISPENSE FORM */}
              <form
                onSubmit={handleRecordSale}
                className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm"
              >
                <h3 className="font-semibold">Quick Counter Sale</h3>
                <p className="mt-1 text-xs text-gray-400">
                  Dispense medication and update inventory immediately
                </p>

                <div className="mt-5 space-y-4">
                  <label className="block text-xs font-medium text-gray-600">
                    Medication / Product
                    <select
                      value={selectedProduct}
                      onChange={(e) => handleProductChange(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm outline-none focus:border-purple-400"
                    >
                      {products.map((p) => (
                        <option key={p.name} value={p.name}>
                          {p.name} ({p.stock} in stock)
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="block text-xs font-medium text-gray-600">
                      Quantity
                      <input
                        type="number"
                        min={1}
                        step={1}
                        required
                        value={quantity}
                        onChange={(e) => setQuantity(Number(e.target.value))}
                        className="mt-1.5 w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm outline-none focus:border-purple-400"
                      />
                    </label>

                    <label className="block text-xs font-medium text-gray-600">
                      Unit Price (₦)
                      <input
                        type="number"
                        min={0}
                        step={1}
                        required
                        value={unitPrice}
                        onChange={(e) => setUnitPrice(Number(e.target.value))}
                        className="mt-1.5 w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm outline-none focus:border-purple-400"
                      />
                    </label>
                  </div>

                  <label className="block text-xs font-medium text-gray-600">
                    Customer / Patient Name
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Walk-in Patient"
                      className="mt-1.5 w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm outline-none focus:border-purple-400"
                    />
                  </label>

                  <div className="flex items-center justify-between rounded-xl bg-purple-50 px-4 py-3 text-xs">
                    <span className="font-medium text-purple-900">
                      Line Total
                    </span>
                    <span className="text-base font-bold text-purple-700">
                      {formatCurrency(quantity * unitPrice)}
                    </span>
                  </div>

                  <button
                    type="submit"
                    className="w-full rounded-xl bg-[#6d43bd] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#59349e]"
                  >
                    Complete Sale & Deduct Stock
                  </button>
                </div>
              </form>

              {/* RECENT SALES LEDGER */}
              <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm xl:col-span-2">
                <div className="mb-5 flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold">Sales & Sync Ledger</h3>
                    <p className="mt-1 text-xs text-gray-400">
                      Real-time feed across Counter POS and RetailMan exports
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[650px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-gray-100 text-xs text-gray-400">
                        <th className="pb-3 font-medium">RECEIPT</th>
                        <th className="pb-3 font-medium">CHANNEL</th>
                        <th className="pb-3 font-medium">ITEMS</th>
                        <th className="pb-3 font-medium">CUSTOMER</th>
                        <th className="pb-3 font-medium">TOTAL</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sales.map((sale) => (
                        <tr
                          key={sale.id}
                          className="border-b border-gray-50 last:border-0"
                        >
                          <td className="py-4">
                            <p className="font-medium">{sale.id}</p>
                            <p className="text-[11px] text-gray-400">
                              {sale.timestamp}
                            </p>
                          </td>
                          <td className="py-4">
                            <span
                              className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                                sale.channel === "RetailMan Sync"
                                  ? "bg-purple-50 text-purple-700"
                                  : "bg-blue-50 text-blue-700"
                              }`}
                            >
                              {sale.channel}
                            </span>
                          </td>
                          <td className="py-4 text-xs text-gray-600">
                            {sale.items
                              .map((i) => `${i.productName} ×${i.quantity}`)
                              .join(", ")}
                          </td>
                          <td className="py-4 text-gray-500">
                            {sale.customerName}
                          </td>
                          <td className="py-4 font-semibold">
                            {formatCurrency(sale.totalAmount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <footer className="mt-10 border-t border-gray-200 py-5 text-center text-xs text-gray-400">
              Deus Pharmacy Intelligence · A Deus Industries product ·
              Prototype v0.2
            </footer>
          </div>
        </section>
      </div>
    </main>
  );
}