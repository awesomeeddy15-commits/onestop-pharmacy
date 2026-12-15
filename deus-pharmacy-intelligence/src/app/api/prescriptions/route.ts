import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin, ONESTOP_ORG_ID, corsHeaders } from "@/app/lib/supabase-admin";

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders });
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const patientName = String(formData.get("patientName") || "").trim();
    const patientPhone = String(formData.get("patientPhone") || "").trim();
    const medicationNotes = String(formData.get("medicationNotes") || "").trim();
    const file = formData.get("file") as File | null;

    if (!patientName || !patientPhone) {
      return NextResponse.json(
        { error: "Patient name and phone number are required." },
        { status: 400, headers: corsHeaders }
      );
    }

    const referenceCode = `RX-${Date.now().toString().slice(-5)}`;
    let uploadedFilePath: string | null = null;

    if (file && file.size > 0) {
      const ext = file.name.split(".").pop() || "jpg";
      const storagePath = `${ONESTOP_ORG_ID}/${referenceCode}.${ext}`;
      const arrayBuffer = await file.arrayBuffer();

      const { error: uploadErr } = await supabaseAdmin.storage
        .from("prescription-uploads")
        .upload(storagePath, Buffer.from(arrayBuffer), {
          contentType: file.type || "application/octet-stream",
          upsert: true,
        });

      if (uploadErr) {
        return NextResponse.json(
          { error: `File upload failed: ${uploadErr.message}` },
          { status: 500, headers: corsHeaders }
        );
      }
      uploadedFilePath = storagePath;
    }

    const { error: dbErr } = await supabaseAdmin.from("prescriptions").insert({
      organization_id: ONESTOP_ORG_ID,
      reference_code: referenceCode,
      patient_name: patientName,
      patient_phone: patientPhone,
      medication_notes: medicationNotes || "Uploaded via OneStop Storefront",
      file_path: uploadedFilePath,
      status: "Pending Review",
    });

    if (dbErr) {
      return NextResponse.json({ error: dbErr.message }, { status: 500, headers: corsHeaders });
    }

    return NextResponse.json({ referenceCode, status: "Pending Review" }, { headers: corsHeaders });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to submit prescription." },
      { status: 500, headers: corsHeaders }
    );
  }
}
