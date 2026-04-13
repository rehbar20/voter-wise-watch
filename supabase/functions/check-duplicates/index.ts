import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Simple fuzzy similarity between two strings (0 to 1)
function similarity(a: string, b: string): number {
  const sa = a.toLowerCase().trim();
  const sb = b.toLowerCase().trim();
  if (sa === sb) return 1;
  if (!sa || !sb) return 0;

  // Bigram similarity
  const bigramsA = new Set<string>();
  const bigramsB = new Set<string>();
  for (let i = 0; i < sa.length - 1; i++) bigramsA.add(sa.slice(i, i + 2));
  for (let i = 0; i < sb.length - 1; i++) bigramsB.add(sb.slice(i, i + 2));

  let intersection = 0;
  bigramsA.forEach((bg) => { if (bigramsB.has(bg)) intersection++; });

  return (2 * intersection) / (bigramsA.size + bigramsB.size);
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { recordId } = await req.json();
    if (!recordId) {
      return new Response(JSON.stringify({ error: "recordId is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Get the new record
    const { data: newRecord, error: fetchErr } = await supabase
      .from("voter_records")
      .select("*")
      .eq("id", recordId)
      .single();

    if (fetchErr || !newRecord) {
      return new Response(JSON.stringify({ error: "Record not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get all other records
    const { data: allRecords } = await supabase
      .from("voter_records")
      .select("*")
      .neq("id", recordId);

    if (!allRecords || allRecords.length === 0) {
      return new Response(JSON.stringify({ isDuplicate: false, matchScore: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let bestMatch: any = null;
    let bestScore = 0;
    let bestFields: string[] = [];

    for (const existing of allRecords) {
      const matchedFields: string[] = [];
      let totalScore = 0;
      let checks = 0;

      // Exact voter ID match — very strong signal
      if (newRecord.voter_id_number.toLowerCase() === existing.voter_id_number.toLowerCase()) {
        matchedFields.push("voter_id");
        totalScore += 100;
        checks += 1;
      }

      // Name similarity
      const nameSim = similarity(newRecord.full_name, existing.full_name);
      if (nameSim > 0.6) {
        matchedFields.push("name");
        totalScore += nameSim * 100;
      }
      checks += 1;

      // DOB match
      if (newRecord.date_of_birth === existing.date_of_birth) {
        matchedFields.push("dob");
        totalScore += 100;
      }
      checks += 1;

      // Address similarity
      const addrSim = similarity(newRecord.address, existing.address);
      if (addrSim > 0.5) {
        matchedFields.push("address");
        totalScore += addrSim * 100;
      }
      checks += 1;

      // Gender match
      if (newRecord.gender === existing.gender) {
        matchedFields.push("gender");
        totalScore += 100;
      }
      checks += 1;

      const avgScore = totalScore / checks;

      // Use AI for face comparison if both have photos
      if (newRecord.photo_url && existing.photo_url) {
        try {
          const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
          if (LOVABLE_API_KEY) {
            const aiResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
              method: "POST",
              headers: {
                Authorization: `Bearer ${LOVABLE_API_KEY}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                model: "google/gemini-2.5-flash",
                messages: [
                  {
                    role: "system",
                    content: "You are a face comparison assistant. Compare the two face photos and respond with ONLY a JSON object: {\"same_person\": true/false, \"confidence\": 0.0-1.0}. No other text.",
                  },
                  {
                    role: "user",
                    content: [
                      { type: "text", text: "Are these the same person? Compare their faces." },
                      { type: "image_url", image_url: { url: newRecord.photo_url } },
                      { type: "image_url", image_url: { url: existing.photo_url } },
                    ],
                  },
                ],
              }),
            });

            if (aiResp.ok) {
              const aiData = await aiResp.json();
              const content = aiData.choices?.[0]?.message?.content || "";
              try {
                const jsonStr = content.replace(/```json\n?|```/g, "").trim();
                const faceResult = JSON.parse(jsonStr);
                if (faceResult.same_person && faceResult.confidence > 0.7) {
                  matchedFields.push("face");
                  totalScore += faceResult.confidence * 100;
                  checks += 1;
                }
              } catch { /* ignore parse errors */ }
            }
          }
        } catch (e) {
          console.error("Face comparison error:", e);
        }
      }

      const finalScore = Math.round(totalScore / checks);

      if (finalScore > bestScore && matchedFields.length >= 2) {
        bestScore = finalScore;
        bestMatch = existing;
        bestFields = matchedFields;
      }
    }

    const isDuplicate = bestScore >= 60 && bestFields.length >= 2;

    if (isDuplicate && bestMatch) {
      // Update the new record as duplicate
      await supabase
        .from("voter_records")
        .update({
          is_duplicate: true,
          duplicate_of: bestMatch.id,
          match_score: bestScore,
          matched_fields: bestFields,
          status: "flagged",
        })
        .eq("id", recordId);
    } else {
      await supabase
        .from("voter_records")
        .update({ status: "verified" })
        .eq("id", recordId);
    }

    return new Response(
      JSON.stringify({
        isDuplicate,
        matchScore: bestScore,
        matchedFields: bestFields,
        matchedRecordId: bestMatch?.id || null,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error("check-duplicates error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
