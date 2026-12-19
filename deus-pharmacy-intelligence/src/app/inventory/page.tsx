"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { Sidebar } from "../components/Sidebar";
import {
  STORAGE_KEY,
  daysUntil,
  demoProducts,
  formatCurrency,
  getStockStatus,
  type Product,
} from "../lib/demo-data";

const emptyProduct: Product = {
  name: "",
  category: "",
  stock: 0,
  reorderLevel: 10,
  unitCost: 0,
  expiryDate: "",
};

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

type ApiCatalogProduct = {
  name: string;
  category?: string;
  stock?: number;
  reorder_level?: number;
  reorderLevel?: number;
  unit_cost_ngn?: number;
  unitCost?: number;
  price_ngn?: number;
  expiry_date?: string | null;
  expiryDate?: string;
};

function mapApiProductToLocal(p: ApiCatalogProduct): Product {
  return {
    name: p.name,
    category: p.category || "General",
    stock: Number(p.stock ?? 0),
    reorderLevel: Number(p.reorder_level ?? p.reorderLevel ?? 10),
    unitCost: Number(
      p.unit_cost_ngn ??
        p.unitCost ??
        (p.price_ngn ? Math.round(Number(p.price_ngn) / 1.35) : 0)
    ),
    expiryDate: (p.expiry_date || p.expiryDate || "").slice(0, 10),
  };
}

export default function InventoryPage() {
  const [products, setProducts] = useState<Product[]>(() =>
    demoProducts.map((product) => ({ ...product }))
  );
  const [storageReady, setStorageReady] = useState(false);
  const [today, setToday] = useState<Date | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string>("");

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [showForm, setShowForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<Product>(emptyProduct);
  const [activeTab, setActiveTab] = useState<"products" | "expiry">(
    "products"
  );

  const fileInputRef = useRef<HTMLInputElement>(null);

  const syncProductsToCloud = async (items: Product[], label = "inventory") => {
    setSyncing(true);
    try {
      const res = await fetch("/api/catalog/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ products: items }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Cloud sync failed");
      setSyncStatus(
        `Synced ${data.importedCount} ${label} item(s) to cloud database.`
      );
      return true;
    } catch (err) {
      console.error("Cloud sync error:", err);
      setSyncStatus("Saved locally only — cloud sync failed.");
      return false;
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    setToday(new Date());

    const params = new URLSearchParams(window.location.search);
    if (params.get("tab") === "expiry") {
      setActiveTab("expiry");
    }
    if (params.get("add") === "1") {
      setEditingProduct(null);
      setForm({ ...emptyProduct });
      setShowForm(true);
    }

    // 1. Hydrate immediately from localStorage so UI is fast
    try {
      const savedProducts = localStorage.getItem(STORAGE_KEY);
      if (savedProducts) {
        const parsedProducts = JSON.parse(savedProducts);
        if (Array.isArray(parsedProducts) && parsedProducts.length > 0) {
          setProducts(parsedProducts);
        }
      }
    } catch (error) {
      console.error("Could not load saved inventory:", error);
    }

    // 2. Pull live shared catalog from Supabase (/api/catalog)
    fetch("/api/catalog")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.products) && data.products.length > 0) {
          const mapped = data.products.map(mapApiProductToLocal);
          setProducts(mapped);
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(mapped));
          } catch {}
        }
      })
      .catch((err) => console.error("Could not load live catalog:", err))
      .finally(() => {
        setStorageReady(true);
      });
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(products));
    } catch (error) {
      console.error("Could not save inventory:", error);
    }
  }, [products, storageReady]);

  const categories = useMemo(
    () => ["All", ...Array.from(new Set(products.map((p) => p.category)))],
    [products]
  );

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const matchesSearch =
        product.name.toLowerCase().includes(search.toLowerCase()) ||
        product.category.toLowerCase().includes(search.toLowerCase());

      const matchesCategory =
        categoryFilter === "All" || product.category === categoryFilter;

      const matchesStatus =
        statusFilter === "All" || getStockStatus(product) === statusFilter;

      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [products, search, categoryFilter, statusFilter]);

  const lowStockCount = products.filter(
    (p) => p.stock <= p.reorderLevel
  ).length;

  const criticalCount = products.filter(
    (p) => p.stock <= p.reorderLevel * 0.5
  ).length;

  const inventoryValue = products.reduce(
    (total, p) => total + p.stock * p.unitCost,
    0
  );

  const expiringProducts = products
    .filter((p) => {
      const days = daysUntil(p.expiryDate, today);
      return days !== null && days >= 0 && days <= 90;
    })
    .sort(
      (a, b) =>
        (daysUntil(a.expiryDate, today) ?? 0) -
        (daysUntil(b.expiryDate, today) ?? 0)
    );

  const openAddForm = () => {
    setEditingProduct(null);
    setForm({ ...emptyProduct });
    setShowForm(true);
  };

  const openEditForm = (product: Product) => {
    setEditingProduct(product);
    setForm({ ...product });
    setShowForm(true);
  };

  const handleSaveProduct = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmedName = form.name.trim();
    const trimmedCategory = form.category.trim();

    if (!trimmedName || !trimmedCategory) {
      alert("Please enter a product name and category.");
      return;
    }

    if (form.stock < 0 || form.reorderLevel < 0 || form.unitCost < 0) {
      alert("Stock, reorder level and unit cost cannot be negative.");
      return;
    }

    const expiryDays = daysUntil(form.expiryDate, new Date());
    if (!form.expiryDate || expiryDays === null || expiryDays < 0) {
      alert("Please enter a valid expiry date that has not passed.");
      return;
    }

    const nameCollision = products.some(
      (p) =>
        p.name.toLowerCase() === trimmedName.toLowerCase() &&
        (!editingProduct ||
          p.name.toLowerCase() !== editingProduct.name.toLowerCase())
    );

    if (nameCollision) {
      alert("A product with this name already exists in the inventory.");
      return;
    }

    const cleanedProduct: Product = {
      ...form,
      name: trimmedName,
      category: trimmedCategory,
    };

    setProducts((current) =>
      editingProduct
        ? current.map((p) =>
            p.name === editingProduct.name ? cleanedProduct : p
          )
        : [...current, cleanedProduct]
    );

    setShowForm(false);
    setEditingProduct(null);

    await syncProductsToCloud([cleanedProduct], "product");
  };

  const adjustStock = async (product: Product) => {
    const input = window.prompt(
      `Current stock: ${product.stock}\n\nEnter the quantity to ADD or REMOVE.\nUse a positive number to add stock.\nUse a negative number to remove stock.`
    );

    if (input === null) return;

    const adjustment = Number(input);

    if (!Number.isInteger(adjustment) || adjustment === 0) {
      alert("Enter a non-zero whole number.");
      return;
    }

    const newStock = product.stock + adjustment;

    if (newStock < 0) {
      alert("Stock cannot be reduced below zero.");
      return;
    }

    const updatedProduct: Product = { ...product, stock: newStock };

    setProducts((current) =>
      current.map((p) => (p.name === product.name ? updatedProduct : p))
    );

    await syncProductsToCloud([updatedProduct], "stock adjustment");
  };

  const exportCSV = () => {
    const headers = [
      "name",
      "category",
      "stock",
      "reorderLevel",
      "unitCost",
      "expiryDate",
    ];

    const rows = products.map((p) =>
      [
        p.name,
        p.category,
        p.stock,
        p.reorderLevel,
        p.unitCost,
        p.expiryDate,
      ]
        .map((value) => `"${String(value).replace(/"/g, '""')}"`)
        .join(",")
    );

    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "deus-inventory.csv";
    link.click();

    URL.revokeObjectURL(url);
  };

  const importCSV = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const lines = text.trim().split(/\r?\n/);

      if (lines.length < 2) {
        alert("The CSV file appears to be empty.");
        return;
      }

      const headers = parseCsvLine(lines[0]);

      const requiredHeaders = [
        "name",
        "category",
        "stock",
        "reorderLevel",
        "unitCost",
        "expiryDate",
      ];

      if (!requiredHeaders.every((h) => headers.includes(h))) {
        alert(
          "CSV columns must be: name, category, stock, reorderLevel, unitCost, expiryDate"
        );
        return;
      }

      const columnIndex = (name: string) => headers.indexOf(name);

      const imported: Product[] = lines.slice(1).map((line) => {
        const values = parseCsvLine(line);

        return {
          name: values[columnIndex("name")],
          category: values[columnIndex("category")],
          stock: Number(values[columnIndex("stock")]),
          reorderLevel: Number(values[columnIndex("reorderLevel")]),
          unitCost: Number(values[columnIndex("unitCost")]),
          expiryDate: values[columnIndex("expiryDate")],
        };
      });

      const invalid = imported.some(
        (p) =>
          !p.name ||
          !p.category ||
          !Number.isFinite(p.stock) ||
          !Number.isFinite(p.reorderLevel) ||
          !Number.isFinite(p.unitCost) ||
          p.stock < 0 ||
          p.reorderLevel < 0 ||
          p.unitCost < 0 ||
          !/^\d{4}-\d{2}-\d{2}$/.test(p.expiryDate) ||
          Number.isNaN(new Date(p.expiryDate).getTime())
      );

      if (invalid) {
        alert("Some rows contain invalid data. Please check the CSV file.");
        return;
      }

      setProducts((current) => {
        const updated = [...current];

        imported.forEach((item) => {
          const existingIndex = updated.findIndex(
            (p) => p.name.toLowerCase() === item.name.toLowerCase()
          );

          if (existingIndex >= 0) {
            updated[existingIndex] = item;
          } else {
            updated.push(item);
          }
        });

        return updated;
      });

      const ok = await syncProductsToCloud(imported, "CSV");
      if (ok) {
        alert(
          `${imported.length} product records imported and synced to Supabase! They will now show on mobile too.`
        );
      } else {
        alert(
          `${imported.length} product records imported locally, but could not sync to the cloud database.`
        );
      }
    } catch {
      alert("Unable to read this CSV file.");
    } finally {
      event.target.value = "";
    }
  };

  const downloadTemplate = () => {
    const template =
      "name,category,stock,reorderLevel,unitCost,expiryDate\n" +
      "Ibuprofen 200mg,Analgesics,100,20,75,2027-12-31";

    const blob = new Blob([template], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "deus-inventory-template.csv";
    link.click();

    URL.revokeObjectURL(url);
  };

  return (
    <main className="min-h-screen bg-[#f7f7fb] text-[#252238]">
      <div className="flex min-h-screen">
        <Sidebar />

        <section className="min-w-0 flex-1">
          <header className="flex h-[76px] items-center justify-between border-b border-gray-200 bg-white px-5 sm:px-8">
            <div>
              <p className="text-xs text-gray-400">Workspace / Inventory</p>
              <h2 className="mt-1 text-lg font-semibold">
                Inventory Management
              </h2>
            </div>

            <div className="flex items-center gap-3">
              {syncing && (
                <span className="hidden rounded-full bg-purple-50 px-3 py-1.5 text-xs font-medium text-purple-700 sm:inline-block">
                  SYNCING...
                </span>
              )}
              <span className="hidden rounded-full bg-green-50 px-3 py-1.5 text-xs font-medium text-green-700 sm:inline-block">
                CLOUD SYNC
              </span>
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-purple-100 font-semibold text-purple-700">
                A
              </div>
            </div>
          </header>

          <div className="mx-auto max-w-[1500px] p-5 sm:p-8">
            {syncStatus && (
              <div className="mb-6 flex items-center justify-between rounded-xl border border-purple-100 bg-purple-50 px-4 py-3 text-xs font-medium text-purple-800">
                <span>{syncStatus}</span>
                <button
                  type="button"
                  onClick={() => setSyncStatus("")}
                  className="ml-4 font-semibold text-purple-700 hover:underline"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* PAGE INTRO */}
            <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-sm text-gray-500">Inventory control center</p>
                <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
                  Your inventory.
                </h1>
                <p className="mt-2 text-sm text-gray-500">
                  Monitor stock, manage products and identify inventory risks.
                </p>
              </div>

              <button
                onClick={openAddForm}
                className="rounded-xl bg-[#6d43bd] px-5 py-3 text-sm font-medium text-white shadow-lg shadow-purple-200 transition hover:bg-[#59349e]"
              >
                + Add product
              </button>
            </div>

            {/* SUMMARY CARDS */}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                {
                  label: "Total Products",
                  value: products.length,
                  note: "Products registered",
                },
                {
                  label: "Inventory Value",
                  value: formatCurrency(inventoryValue),
                  note: "Estimated stock cost",
                },
                {
                  label: "Low Stock",
                  value: lowStockCount,
                  note: "At or below reorder level",
                },
                {
                  label: "Critical Stock",
                  value: criticalCount,
                  note: "Immediate review needed",
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm"
                >
                  <p className="text-sm text-gray-500">{item.label}</p>
                  <h3 className="mt-5 text-2xl font-bold">{item.value}</h3>
                  <p className="mt-2 text-xs text-gray-400">{item.note}</p>
                </div>
              ))}
            </div>

            {/* EXPIRY SUMMARY */}
            <div
              id="expiry"
              className="mt-6 flex flex-col justify-between gap-3 rounded-2xl border border-orange-100 bg-orange-50/70 p-5 sm:flex-row sm:items-center"
            >
              <div>
                <p className="font-semibold text-orange-900">
                  Expiry monitoring
                </p>
                <p className="mt-1 text-sm text-orange-800/70">
                  {expiringProducts.length} products are due to expire within
                  the next 90 days.
                </p>
              </div>
              <button
                onClick={() => setActiveTab("expiry")}
                className="rounded-lg border border-orange-200 bg-white px-4 py-2 text-sm font-medium text-orange-800 hover:bg-orange-100"
              >
                Review expiry →
              </button>
            </div>

            {/* INVENTORY PANEL */}
            <div className="mt-6 overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
              <div className="flex flex-col justify-between gap-4 border-b border-gray-100 p-5 lg:flex-row lg:items-center">
                <div>
                  <h3 className="font-semibold">Product inventory</h3>
                  <p className="mt-1 text-xs text-gray-400">
                    {products.length} registered products
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    onChange={importCSV}
                    className="hidden"
                  />

                  <button
                    onClick={downloadTemplate}
                    className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-600 hover:bg-gray-50"
                  >
                    CSV template
                  </button>

                  <button
                    onClick={() => fileInputRef.current?.click()}
                    disabled={syncing}
                    className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50"
                  >
                    ↑ Import CSV
                  </button>

                  <button
                    onClick={exportCSV}
                    className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-600 hover:bg-gray-50"
                  >
                    ↓ Export CSV
                  </button>
                </div>
              </div>

              {/* TABS */}
              <div className="flex gap-6 border-b border-gray-100 px-5">
                <button
                  onClick={() => setActiveTab("products")}
                  className={`border-b-2 py-4 text-sm font-medium ${
                    activeTab === "products"
                      ? "border-purple-600 text-purple-700"
                      : "border-transparent text-gray-400"
                  }`}
                >
                  All products
                </button>
                <button
                  onClick={() => setActiveTab("expiry")}
                  className={`border-b-2 py-4 text-sm font-medium ${
                    activeTab === "expiry"
                      ? "border-purple-600 text-purple-700"
                      : "border-transparent text-gray-400"
                  }`}
                >
                  Expiry watch ({expiringProducts.length})
                </button>
              </div>

              {activeTab === "products" ? (
                <>
                  {/* FILTERS */}
                  <div className="grid gap-3 p-5 md:grid-cols-3">
                    <input
                      type="search"
                      placeholder="Search product or category..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none transition focus:border-purple-400 focus:ring-2 focus:ring-purple-100"
                    />

                    <select
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      className="rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-purple-400"
                    >
                      {categories.map((category) => (
                        <option key={category}>{category}</option>
                      ))}
                    </select>

                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-purple-400"
                    >
                      <option value="All">All stock statuses</option>
                      <option value="Healthy">Healthy</option>
                      <option value="Low stock">Low stock</option>
                      <option value="Critical">Critical</option>
                    </select>
                  </div>

                  {/* PRODUCT TABLE */}
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[850px] text-left text-sm">
                      <thead className="bg-gray-50 text-[11px] text-gray-400">
                        <tr>
                          <th className="px-5 py-4 font-medium">PRODUCT</th>
                          <th className="px-5 py-4 font-medium">CATEGORY</th>
                          <th className="px-5 py-4 font-medium">STOCK</th>
                          <th className="px-5 py-4 font-medium">
                            REORDER LEVEL
                          </th>
                          <th className="px-5 py-4 font-medium">UNIT COST</th>
                          <th className="px-5 py-4 font-medium">STATUS</th>
                          <th className="px-5 py-4 font-medium">ACTIONS</th>
                        </tr>
                      </thead>

                      <tbody>
                        {filteredProducts.map((product) => {
                          const status = getStockStatus(product);

                          return (
                            <tr
                              key={product.name}
                              className="border-b border-gray-50 last:border-0 hover:bg-purple-50/30"
                            >
                              <td className="px-5 py-4 font-medium">
                                {product.name}
                              </td>
                              <td className="px-5 py-4 text-gray-500">
                                {product.category}
                              </td>
                              <td className="px-5 py-4 font-semibold">
                                {product.stock}
                              </td>
                              <td className="px-5 py-4 text-gray-500">
                                {product.reorderLevel}
                              </td>
                              <td className="px-5 py-4 text-gray-500">
                                {formatCurrency(product.unitCost)}
                              </td>
                              <td className="px-5 py-4">
                                <span
                                  className={`rounded-full px-3 py-1 text-[11px] font-medium ${
                                    status === "Healthy"
                                      ? "bg-green-50 text-green-700"
                                      : status === "Low stock"
                                        ? "bg-orange-50 text-orange-700"
                                        : "bg-red-50 text-red-700"
                                  }`}
                                >
                                  {status}
                                </span>
                              </td>
                              <td className="px-5 py-4">
                                <div className="flex gap-2">
                                  <button
                                    onClick={() => adjustStock(product)}
                                    className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium hover:bg-gray-50"
                                  >
                                    Adjust
                                  </button>
                                  <button
                                    onClick={() => openEditForm(product)}
                                    className="rounded-lg border border-purple-100 px-3 py-1.5 text-xs font-medium text-purple-700 hover:bg-purple-50"
                                  >
                                    Edit
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}

                        {filteredProducts.length === 0 && (
                          <tr>
                            <td
                              colSpan={7}
                              className="px-5 py-12 text-center text-sm text-gray-400"
                            >
                              No products match your search or filters.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[650px] text-left text-sm">
                    <thead className="bg-gray-50 text-[11px] text-gray-400">
                      <tr>
                        <th className="px-5 py-4 font-medium">PRODUCT</th>
                        <th className="px-5 py-4 font-medium">CATEGORY</th>
                        <th className="px-5 py-4 font-medium">EXPIRY DATE</th>
                        <th className="px-5 py-4 font-medium">
                          DAYS REMAINING
                        </th>
                        <th className="px-5 py-4 font-medium">STOCK</th>
                      </tr>
                    </thead>
                    <tbody>
                      {expiringProducts.map((product) => {
                        const [year, month, day] = product.expiryDate
                          .split("-")
                          .map(Number);
                        const localExpiry = new Date(year, month - 1, day);

                        return (
                          <tr
                            key={product.name}
                            className="border-b border-gray-50"
                          >
                            <td className="px-5 py-4 font-medium">
                              {product.name}
                            </td>
                            <td className="px-5 py-4 text-gray-500">
                              {product.category}
                            </td>
                            <td className="px-5 py-4">
                              {localExpiry.toLocaleDateString("en-NG", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })}
                            </td>
                            <td className="px-5 py-4 font-medium text-orange-700">
                              {daysUntil(product.expiryDate, today) ?? "—"} days
                            </td>
                            <td className="px-5 py-4">{product.stock}</td>
                          </tr>
                        );
                      })}

                      {expiringProducts.length === 0 && (
                        <tr>
                          <td
                            colSpan={5}
                            className="px-5 py-12 text-center text-gray-400"
                          >
                            No products are due to expire within 90 days.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="border-t border-gray-100 px-5 py-4 text-xs text-gray-400">
                Showing{" "}
                {activeTab === "products"
                  ? filteredProducts.length
                  : expiringProducts.length}{" "}
                records · Prototype v0.3
              </div>
            </div>

            <footer className="mt-10 border-t border-gray-200 py-5 text-center text-xs text-gray-400">
              Deus Pharmacy Intelligence · A Deus Industries product ·
              Prototype v0.3
            </footer>
          </div>
        </section>
      </div>

      {/* ADD / EDIT PRODUCT MODAL */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#170f27]/60 p-4 backdrop-blur-sm">
          <div className="my-auto w-full max-w-2xl rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-5">
              <div>
                <h2 className="text-lg font-semibold">
                  {editingProduct ? "Edit product" : "Add new product"}
                </h2>
                <p className="mt-1 text-xs text-gray-400">
                  Enter the product information below.
                </p>
              </div>
              <button
                onClick={() => setShowForm(false)}
                className="rounded-lg px-3 py-2 text-gray-400 hover:bg-gray-100"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="p-6">
              <div className="grid gap-5 sm:grid-cols-2">
                <label className="text-sm font-medium text-gray-600 sm:col-span-2">
                  Product name
                  <input
                    required
                    value={form.name}
                    onChange={(e) =>
                      setForm({ ...form, name: e.target.value })
                    }
                    placeholder="e.g. Ibuprofen 200mg"
                    className="mt-2 w-full rounded-xl border border-gray-200 px-4 py-3 font-normal outline-none focus:border-purple-400"
                  />
                </label>

                <label className="text-sm font-medium text-gray-600">
                  Category
                  <input
                    required
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value })
                    }
                    placeholder="e.g. Analgesics"
                    className="mt-2 w-full rounded-xl border border-gray-200 px-4 py-3 font-normal outline-none focus:border-purple-400"
                  />
                </label>

                <label className="text-sm font-medium text-gray-600">
                  Current stock
                  <input
                    required
                    type="number"
                    min="0"
                    step="1"
                    value={form.stock}
                    onChange={(e) =>
                      setForm({ ...form, stock: Number(e.target.value) })
                    }
                    className="mt-2 w-full rounded-xl border border-gray-200 px-4 py-3 font-normal outline-none focus:border-purple-400"
                  />
                </label>

                <label className="text-sm font-medium text-gray-600">
                  Reorder level
                  <input
                    required
                    type="number"
                    min="0"
                    step="1"
                    value={form.reorderLevel}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        reorderLevel: Number(e.target.value),
                      })
                    }
                    className="mt-2 w-full rounded-xl border border-gray-200 px-4 py-3 font-normal outline-none focus:border-purple-400"
                  />
                </label>

                <label className="text-sm font-medium text-gray-600">
                  Unit purchase cost (₦)
                  <input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.unitCost}
                    onChange={(e) =>
                      setForm({ ...form, unitCost: Number(e.target.value) })
                    }
                    className="mt-2 w-full rounded-xl border border-gray-200 px-4 py-3 font-normal outline-none focus:border-purple-400"
                  />
                </label>

                <label className="text-sm font-medium text-gray-600 sm:col-span-2">
                  Expiry date
                  <input
                    required
                    type="date"
                    value={form.expiryDate}
                    onChange={(e) =>
                      setForm({ ...form, expiryDate: e.target.value })
                    }
                    className="mt-2 w-full rounded-xl border border-gray-200 px-4 py-3 font-normal outline-none focus:border-purple-400"
                  />
                </label>
              </div>

              <div className="mt-7 flex flex-col-reverse justify-end gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-xl border border-gray-200 px-5 py-3 text-sm font-medium text-gray-600 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#6d43bd] px-6 py-3 text-sm font-medium text-white hover:bg-[#59349e]"
                >
                  {editingProduct ? "Save changes" : "Add product"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}