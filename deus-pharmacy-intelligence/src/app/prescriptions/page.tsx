"use client";

import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Sidebar } from "../components/Sidebar";
import {
  PRESCRIPTIONS_STORAGE_KEY,
  SALES_STORAGE_KEY,
  STORAGE_KEY,
  demoPrescriptions,
  demoProducts,
  demoSales,
  formatCurrency,
  type PrescriptionRecord,
  type Product,
  type SaleRecord,
} from "../lib/demo-data";

export default function PrescriptionsPage() {
  const [products, setProducts] = useState<Product[]>(demoProducts);
  const [sales, setSales] = useState<SaleRecord[]>(demoSales);
  const [prescriptions, setPrescriptions] =
    useState<PrescriptionRecord[]>(demoPrescriptions);
  const [storageReady, setStorageReady] = useState(false);

  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [showModal, setShowModal] = useState(false);
  const [bannerMessage, setBannerMessage] = useState("");

  const [patientName, setPatientName] = useState("");
  const [patientPhone, setPatientPhone] = useState("");
  const [prescriber, setPrescriber] = useState("");
  const [medication, setMedication] = useState(demoProducts[0].name);
  const [dosageInstructions, setDosageInstructions] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    try {
      const savedProducts = localStorage.getItem(STORAGE_KEY);
      if (savedProducts) {
        const parsed = JSON.parse(savedProducts);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setProducts(parsed);
          setMedication(parsed[0].name);
        }
      }

      const savedSales = localStorage.getItem(SALES_STORAGE_KEY);
      if (savedSales) {
        const parsedSales = JSON.parse(savedSales);
        if (Array.isArray(parsedSales)) {
          setSales(parsedSales);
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
      console.error("Could not load prescriptions state:", error);
    } finally {
      setStorageReady(true);
    }
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(products));
      localStorage.setItem(SALES_STORAGE_KEY, JSON.stringify(sales));
      localStorage.setItem(
        PRESCRIPTIONS_STORAGE_KEY,
        JSON.stringify(prescriptions)
      );
    } catch (error) {
      console.error("Could not save prescriptions state:", error);
    }
  }, [products, sales, prescriptions, storageReady]);

  const filteredPrescriptions = useMemo(() => {
    if (statusFilter === "All") return prescriptions;
    return prescriptions.filter((rx) => rx.status === statusFilter);
  }, [prescriptions, statusFilter]);

  const pendingCount = prescriptions.filter(
    (rx) => rx.status === "Pending Review"
  ).length;

  const dispensedCount = prescriptions.filter(
    (rx) => rx.status === "Verified & Dispensed"
  ).length;

  const handleVerifyAndDispense = (rx: PrescriptionRecord) => {
    const product = products.find(
      (p) => p.name.toLowerCase() === rx.medication.toLowerCase()
    );

    if (!product) {
      alert(`Medication "${rx.medication}" was not found in inventory.`);
      return;
    }

    if (product.stock < rx.quantity) {
      alert(
        `Insufficient stock for ${product.name}. Needed: ${rx.quantity}, Available: ${product.stock}.`
      );
      return;
    }

    const sellingPrice = Math.round(product.unitCost * 1.35);
    const now = new Date();
    const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(now.getDate()).padStart(2, "0")} ${String(
      now.getHours()
    ).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

    const saleRecord: SaleRecord = {
      id: `RX-SALE-${rx.id.replace("RX-", "")}`,
      timestamp: stamp,
      channel: "Online Order",
      customerName: rx.patientName,
      items: [
        {
          productName: product.name,
          quantity: rx.quantity,
          unitPrice: sellingPrice,
        },
      ],
      totalAmount: rx.quantity * sellingPrice,
    };

    setProducts((current) =>
      current.map((p) =>
        p.name === product.name ? { ...p, stock: p.stock - rx.quantity } : p
      )
    );
    setSales((current) => [saleRecord, ...current]);
    setPrescriptions((current) =>
      current.map((item) =>
        item.id === rx.id
          ? { ...item, status: "Verified & Dispensed" }
          : item
      )
    );

    setBannerMessage(
      `${rx.id} verified & dispensed for ${rx.patientName} — ${rx.quantity}× ${product.name} deducted from stock and logged to Sales (${formatCurrency(saleRecord.totalAmount)}).`
    );
  };

  const handleReject = (rx: PrescriptionRecord) => {
    setPrescriptions((current) =>
      current.map((item) =>
        item.id === rx.id ? { ...item, status: "Rejected" } : item
      )
    );
    setBannerMessage(`${rx.id} marked as Rejected.`);
  };

  const handleCreatePrescription = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!patientName.trim() || !prescriber.trim() || !dosageInstructions.trim()) {
      alert("Please fill in patient name, prescriber, and dosage instructions.");
      return;
    }

    const now = new Date();
    const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(now.getDate()).padStart(2, "0")} ${String(
      now.getHours()
    ).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

    const newRx: PrescriptionRecord = {
      id: `RX-${Math.floor(4100 + Math.random() * 899)}`,
      submittedAt: stamp,
      patientName: patientName.trim(),
      patientPhone: patientPhone.trim() || "Not provided",
      prescriber: prescriber.trim(),
      medication,
      dosageInstructions: dosageInstructions.trim(),
      quantity: Math.max(1, quantity),
      status: "Pending Review",
      notes: notes.trim() || undefined,
    };

    setPrescriptions((current) => [newRx, ...current]);
    setPatientName("");
    setPatientPhone("");
    setPrescriber("");
    setDosageInstructions("");
    setQuantity(1);
    setNotes("");
    setShowModal(false);
    setBannerMessage(
      `Prescription ${newRx.id} queued for pharmacist verification.`
    );
  };

  return (
    <main className="min-h-screen bg-[#f7f7fb] text-[#252238]">
      <div className="flex min-h-screen">
        <Sidebar />

        <section className="min-w-0 flex-1">
          <header className="flex h-[76px] items-center justify-between border-b border-gray-200 bg-white px-5 sm:px-8">
            <div>
              <p className="text-xs text-gray-400">
                Workspace / Clinical & Dispensing
              </p>
              <h2 className="mt-1 text-lg font-semibold">
                Prescription Verification Queue
              </h2>
            </div>

            <div className="flex items-center gap-3">
              <span className="hidden rounded-full bg-purple-50 px-3 py-1.5 text-xs font-medium text-purple-700 sm:inline-block">
                PHARMACIST PORTAL
              </span>
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-purple-100 font-semibold text-purple-700">
                P
              </div>
            </div>
          </header>

          <div className="mx-auto max-w-[1500px] p-5 sm:p-8">
            <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-sm text-gray-500">
                  Telemedicine & walk-in Rx intake
                </p>
                <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
                  Prescriptions.
                </h1>
                <p className="mt-2 text-sm text-gray-500">
                  Verify doctor orders, check live stock, and dispense directly
                  into the sales ledger.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowModal(true)}
                className="rounded-xl bg-[#6d43bd] px-5 py-3 text-sm font-medium text-white shadow-lg shadow-purple-200 transition hover:bg-[#59349e]"
              >
                + Log Prescription
              </button>
            </div>

            {bannerMessage && (
              <div className="mb-6 flex items-center justify-between rounded-xl border border-purple-200 bg-purple-50 px-4 py-3 text-xs font-medium text-purple-900">
                <span>{bannerMessage}</span>
                <button
                  type="button"
                  onClick={() => setBannerMessage("")}
                  className="ml-4 text-purple-700 hover:underline"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* SUMMARY CARDS */}
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                <p className="text-sm text-gray-500">Awaiting Verification</p>
                <h3 className="mt-4 text-3xl font-bold text-orange-600">
                  {pendingCount}
                </h3>
                <p className="mt-2 text-xs text-gray-400">
                  Requires licensed pharmacist sign-off
                </p>
              </div>

              <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                <p className="text-sm text-gray-500">Verified & Dispensed</p>
                <h3 className="mt-4 text-3xl font-bold text-green-700">
                  {dispensedCount}
                </h3>
                <p className="mt-2 text-xs text-gray-400">
                  Stock deducted & synced to ledger
                </p>
              </div>

              <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                <p className="text-sm text-gray-500">Total Rx Logged</p>
                <h3 className="mt-4 text-3xl font-bold">
                  {prescriptions.length}
                </h3>
                <p className="mt-2 text-xs text-gray-400">
                  One Stop Pharmacy Uyo pilot
                </p>
              </div>
            </div>

            {/* FILTER TABS & QUEUE */}
            <div className="mt-6 overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
              <div className="flex flex-wrap gap-3 border-b border-gray-100 p-5">
                {[
                  "All",
                  "Pending Review",
                  "Verified & Dispensed",
                  "Rejected",
                ].map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setStatusFilter(tab)}
                    className={`rounded-xl px-4 py-2 text-xs font-medium transition ${
                      statusFilter === tab
                        ? "bg-[#6d43bd] text-white"
                        : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              <div className="divide-y divide-gray-100">
                {filteredPrescriptions.map((rx) => {
                  const stockItem = products.find(
                    (p) => p.name.toLowerCase() === rx.medication.toLowerCase()
                  );
                  const availableStock = stockItem?.stock ?? 0;
                  const inStock = availableStock >= rx.quantity;

                  return (
                    <div
                      key={rx.id}
                      className="flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-mono text-xs font-semibold text-purple-700">
                            {rx.id}
                          </span>
                          <span className="font-semibold">{rx.patientName}</span>
                          <span className="text-xs text-gray-400">
                            · {rx.patientPhone}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              rx.status === "Verified & Dispensed"
                                ? "bg-green-50 text-green-700"
                                : rx.status === "Pending Review"
                                  ? "bg-orange-50 text-orange-700"
                                  : "bg-red-50 text-red-700"
                            }`}
                          >
                            {rx.status}
                          </span>
                        </div>

                        <p className="text-sm text-gray-800">
                          <span className="font-medium">{rx.medication}</span> ×{" "}
                          <span className="font-semibold">{rx.quantity}</span> —{" "}
                          <span className="text-gray-600">
                            {rx.dosageInstructions}
                          </span>
                        </p>

                        <p className="text-xs text-gray-400">
                          Prescribed by {rx.prescriber} · {rx.submittedAt}
                          {rx.notes ? ` · Note: ${rx.notes}` : ""}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <span
                          className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                            inStock
                              ? "bg-green-50 text-green-700"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          Stock: {availableStock} units
                        </span>

                        {rx.status === "Pending Review" && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleVerifyAndDispense(rx)}
                              className="rounded-xl bg-[#6d43bd] px-4 py-2 text-xs font-medium text-white hover:bg-[#59349e]"
                            >
                              Verify & Dispense
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReject(rx)}
                              className="rounded-xl border border-gray-200 px-3 py-2 text-xs font-medium text-gray-600 hover:bg-gray-50"
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}

                {filteredPrescriptions.length === 0 && (
                  <div className="p-12 text-center text-sm text-gray-400">
                    No prescriptions in this category.
                  </div>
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

      {/* LOG PRESCRIPTION MODAL */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#170f27]/60 p-4 backdrop-blur-sm">
          <div className="my-auto w-full max-w-xl rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-5">
              <div>
                <h2 className="text-lg font-semibold">
                  Log New Prescription
                </h2>
                <p className="mt-1 text-xs text-gray-400">
                  Add a walk-in or telemedicine prescription to the pharmacist
                  queue
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg px-3 py-2 text-gray-400 hover:bg-gray-100"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreatePrescription} className="space-y-4 p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-xs font-medium text-gray-600">
                  Patient Full Name
                  <input
                    required
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    placeholder="e.g. Iniobong Akpan"
                    className="mt-1.5 w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm outline-none focus:border-purple-400"
                  />
                </label>

                <label className="text-xs font-medium text-gray-600">
                  Patient Phone / WhatsApp
                  <input
                    value={patientPhone}
                    onChange={(e) => setPatientPhone(e.target.value)}
                    placeholder="e.g. 0803 123 4567"
                    className="mt-1.5 w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm outline-none focus:border-purple-400"
                  />
                </label>
              </div>

              <label className="block text-xs font-medium text-gray-600">
                Prescriber / Clinic
                <input
                  required
                  value={prescriber}
                  onChange={(e) => setPrescriber(e.target.value)}
                  placeholder="e.g. Dr. E. Obot (Nwaniba Medical Center)"
                  className="mt-1.5 w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm outline-none focus:border-purple-400"
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-3">
                <label className="text-xs font-medium text-gray-600 sm:col-span-2">
                  Medication
                  <select
                    value={medication}
                    onChange={(e) => setMedication(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm outline-none focus:border-purple-400"
                  >
                    {products.map((p) => (
                      <option key={p.name} value={p.name}>
                        {p.name} ({p.stock} left)
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-xs font-medium text-gray-600">
                  Quantity
                  <input
                    required
                    type="number"
                    min={1}
                    step={1}
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="mt-1.5 w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm outline-none focus:border-purple-400"
                  />
                </label>
              </div>

              <label className="block text-xs font-medium text-gray-600">
                Dosage & Sig Instructions
                <input
                  required
                  value={dosageInstructions}
                  onChange={(e) => setDosageInstructions(e.target.value)}
                  placeholder="e.g. 1 tablet twice daily for 7 days"
                  className="mt-1.5 w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm outline-none focus:border-purple-400"
                />
              </label>

              <label className="block text-xs font-medium text-gray-600">
                Clinical Notes (Optional)
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Allergies, refill cycle, or delivery preference"
                  className="mt-1.5 w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm outline-none focus:border-purple-400"
                />
              </label>

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-gray-200 px-5 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#6d43bd] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#59349e]"
                >
                  Queue Prescription
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}