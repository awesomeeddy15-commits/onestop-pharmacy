import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

const supabase = createClient(supabaseUrl, supabaseKey);

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

type IncomingProduct = {
  name: string;
  category?: string;
  description?: string;
  price_ngn?: number;
  unitCost?: number;
  stock?: number;
  reorderLevel?: number;
  expiryDate?: string;
  is_prescription_only?: boolean;
};

function toSlug(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const rows: IncomingProduct[] = Array.isArray(body?.products) ? body.products : [];

    if (rows.length === 0) {
      return NextResponse.json(
        { error: "No products provided in CSV payload." },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const formatted = rows
      .filter((r) => r && r.name && String(r.name).trim().length > 0)
      .map((r) => {
        const stock = Number(r.stock ?? 0);
        const reorder = Number(r.reorderLevel ?? 15);
        const unitCost = Number(r.unitCost ?? 0);
        const retailPrice =
          r.price_ngn !== undefined && Number(r.price_ngn) > 0
            ? Number(r.price_ngn)
            : Math.round(unitCost * 1.35);

        return {
          slug: toSlug(r.name),
          name: r.name.trim(),
          category: (r.category || "General").trim(),
          description: (r.description || "").trim(),
          price_ngn: retailPrice,
          unit_cost_ngn: unitCost,
          stock,
          reorder_level: reorder,
          expiry_date: r.expiryDate || null,
          is_prescription_only: Boolean(r.is_prescription_only),
          stock_status:
            stock <= 0 ? "Out of Stock" : stock <= reorder ? "Low Stock" : "In Stock",
        };
      });

    const { error } = await supabase
      .from("products")
      .upsert(formatted, { onConflict: "slug" });

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500, headers: CORS_HEADERS }
      );
    }

    return NextResponse.json(
      { ok: true, importedCount: formatted.length },
      { status: 200, headers: CORS_HEADERS }
    );
    
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to import CSV";
    return NextResponse.json({ error: message }, { status: 500, headers: CORS_HEADERS });
  }
}