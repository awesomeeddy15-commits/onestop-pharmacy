import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin, ONESTOP_ORG_ID, corsHeaders } from "@/app/lib/supabase-admin";

const DELIVERY_FEES_NGN: Record<string, number> = {
  "Zone A — Ewet Housing / Shelter Afrique / Oron Rd": 1000,
  "Zone B — Ikot Ekpene Rd / Uniuyo / Nwaniba / Abak Rd": 1500,
  "Zone C — Outskirts (Ibesikpo / Mbiabong / Airport Rd)": 2000,
  "Store Pickup — OneStop Pharmacy Uyo": 0,
};

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { customerName, customerPhone, deliveryZone, deliveryAddress, items } = body;

    if (!customerName || !customerPhone || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { error: "Customer name, phone, and at least one item are required." },
        { status: 400, headers: corsHeaders }
      );
    }

    const subtotalNgn = items.reduce(
      (sum: number, item: { price: number; quantity: number }) =>
        sum + Number(item.price) * Number(item.quantity),
      0
    );
    const deliveryFeeNgn = DELIVERY_FEES_NGN[deliveryZone] ?? 1500;
    const totalNgn = subtotalNgn + deliveryFeeNgn;
    const requiresRxReview = items.some((item: { is_prescription_only?: boolean }) =>
      Boolean(item.is_prescription_only)
    );

    const orderNumber = `OSP-${Date.now().toString().slice(-6)}`;
    const status = requiresRxReview ? "pending_pharmacist_review" : "confirmed";

    const { data: order, error: orderError } = await supabaseAdmin
      .from("orders")
      .insert({
        organization_id: ONESTOP_ORG_ID,
        order_number: orderNumber,
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        delivery_zone: deliveryZone || "Zone A — Ewet Housing / Shelter Afrique / Oron Rd",
        delivery_address: deliveryAddress?.trim() || null,
        delivery_fee_kobo: Math.round(deliveryFeeNgn * 100),
        subtotal_kobo: Math.round(subtotalNgn * 100),
        total_kobo: Math.round(totalNgn * 100),
        requires_rx_review: requiresRxReview,
        status,
      })
      .select()
      .single();

    if (orderError || !order) {
      return NextResponse.json(
        { error: orderError?.message || "Failed to create order." },
        { status: 500, headers: corsHeaders }
      );
    }

    const orderItemsPayload = items.map(
      (item: { id?: string; name: string; quantity: number; price: number }) => ({
        order_id: order.id,
        product_id: item.id && item.id.length === 36 ? item.id : null,
        product_name: item.name,
        quantity: Number(item.quantity),
        unit_price_kobo: Math.round(Number(item.price) * 100),
      })
    );

    await supabaseAdmin.from("order_items").insert(orderItemsPayload);

    return NextResponse.json(
      { orderNumber, status, requiresRxReview, totalNgn },
      { headers: corsHeaders }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid order request" },
      { status: 500, headers: corsHeaders }
    );
  }
}
