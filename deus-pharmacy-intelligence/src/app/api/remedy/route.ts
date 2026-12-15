import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin, ONESTOP_ORG_SLUG, corsHeaders } from "@/app/lib/supabase-admin";

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders });
}

export async function POST(req: NextRequest) {
  try {
    const { message } = await req.json();
    const text = String(message || "").trim();
    const lower = text.toLowerCase();

    const redFlags = ["chest pain", "can't breathe", "difficulty breathing", "unconscious", "heavy bleeding", "seizure", "swollen face"];
    if (redFlags.some((flag) => lower.includes(flag))) {
      return NextResponse.json(
        {
          reply:
            "<strong>Urgent Warning:</strong> These symptoms require immediate medical attention. Please visit the nearest emergency hospital in Uyo or call emergency services right away rather than relying on home remedies.",
        },
        { headers: corsHeaders }
      );
    }

    const uyoHour = Number(
      new Intl.DateTimeFormat("en-GB", {
        timeZone: "Africa/Lagos",
        hour: "numeric",
        hour12: false,
      }).format(new Date())
    );
    const isShopOpen = uyoHour >= 8 && uyoHour < 21;

    const { data: catalog } = await supabaseAdmin.rpc("get_public_catalog", {
      p_org_slug: ONESTOP_ORG_SLUG,
    });

    const matches = (catalog || []).filter((item: { name: string; category: string }) => {
      const words = lower.split(/\s+/).filter((w) => w.length > 3);
      return words.some(
        (w) => item.name.toLowerCase().includes(w) || item.category.toLowerCase().includes(w)
      );
    });

    if (matches.length > 0) {
      const top = matches[0];
      const rxNote = top.is_prescription_only
        ? " <em>(Prescription required — upload your doctor's note in the <strong>Prescriptions</strong> tab for pharmacist verification.)</em>"
        : " Available for immediate order in the <strong>Wellness Store</strong>.";

      return NextResponse.json(
        {
          reply: `<strong>${top.name}</strong> (${top.category}) is currently <strong>${top.stock_status}</strong> at OneStop Pharmacy Uyo at <strong>₦${Number(top.price_ngn).toLocaleString("en-NG")}</strong>.${rxNote}`,
        },
        { headers: corsHeaders }
      );
    }

    if (lower.includes("headache") || lower.includes("fever") || lower.includes("migraine")) {
      const closingNote = isShopOpen
        ? "Our Uyo pharmacy desk is open right now—tap the phone icon in the dock to speak directly with our duty pharmacist."
        : "Our Uyo storefront is currently in after-hours mode (reopens 8:00 AM). You can queue Paracetamol 500mg in your bag now for morning dispatch.";
      return NextResponse.json(
        {
          reply: `<strong>Safe Home Care:</strong> Rest in a cool, dim room, drink plenty of water or oral rehydration fluids, and apply a cool damp compress to your forehead. Avoid combining multiple painkillers. ${closingNote}`,
        },
        { headers: corsHeaders }
      );
    }

    if (lower.includes("branch") || lower.includes("location") || lower.includes("uyo") || lower.includes("where")) {
      return NextResponse.json(
        {
          reply: `<strong>OneStop Pharmacy &bull; Uyo:</strong> Open daily from <strong>8:00 AM – 9:00 PM (WAT)</strong> with same-day dispatch across Ewet Housing, Shelter Afrique, Oron Road, Ikot Ekpene Road, and Uniuyo axes.`,
        },
        { headers: corsHeaders }
      );
    }

    return NextResponse.json(
      {
        reply: isShopOpen
          ? "I can check live Uyo stock, help you upload a prescription in the <strong>Prescriptions</strong> tab, or connect you directly with our duty pharmacist in <strong>Talk to Us</strong>."
          : "Our Uyo branches are closed for the night (reopening at 8:00 AM), but I can share safe home-care comfort steps, check stock for morning dispatch, or queue your prescription upload now.",
      },
      { headers: corsHeaders }
    );
  } catch {
    return NextResponse.json(
      { reply: "Unable to reach Remedy server right now. Please tap the phone icon to message our Uyo pharmacist on WhatsApp." },
      { status: 500, headers: corsHeaders }
    );
  }
}
