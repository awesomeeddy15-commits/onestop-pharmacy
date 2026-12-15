import { NextResponse } from "next/server";
import { supabaseAdmin, ONESTOP_ORG_SLUG, corsHeaders } from "@/app/lib/supabase-admin";

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders });
}

export async function GET() {
  const { data, error } = await supabaseAdmin.rpc("get_public_catalog", {
    p_org_slug: ONESTOP_ORG_SLUG,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500, headers: corsHeaders });
  }

  return NextResponse.json({ products: data || [] }, { headers: corsHeaders });
}
