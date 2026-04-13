import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function bigram(s: string): Set<string> {
  const t = s.toLowerCase().trim();
  const bg = new Set<string>();
  for (let i = 0; i < t.length - 1; i++) bg.add(t.slice(i, i + 2));
  return bg;
}

function similarity(a: string, b: string): number {
  const sa = a?.toLowerCase().trim() || "";
  const sb = b?.toLowerCase().trim() || "";
  if (sa === sb) return 1;
  if (!sa || !sb) return 0;
  const ba = bigram(sa);
  const bb = bigram(sb);
  let inter = 0;
  ba.forEach((bg) => { if (bb.has(bg)) inter++; });
  return (2 * inter) / (ba.size + bb.size);
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { recordIds } = await req.json();
    if (!recordIds || !Array.isArray(recordIds) || recordIds.length === 0) {
      return new Response(JSON.stringify({ error: "recordIds array required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Fetch all uploaded records
    const { data: records, error } = await supabase
      .from("voter_records")
      .select("*")
      .in("id", recordIds);

    if (error || !records) {
      return new Response(JSON.stringify({ error: "Failed to fetch records" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const duplicates: Array<{
      record: any;
      duplicateOf: any;
      score: number;
      matchedFields: string[];
    }> = [];

    const flaggedIds = new Set<string>();

    // Compare each pair
    for (let i = 0; i < records.length; i++) {
      if (flaggedIds.has(records[i].id)) continue;

      for (let j = i + 1; j < records.length; j++) {
        if (flaggedIds.has(records[j].id)) continue;

        const a = records[i];
        const b = records[j];
        const matchedFields: string[] = [];
        let totalScore = 0;
        let checks = 0;

        // Voter ID exact match
        if (a.voter_id_number && b.voter_id_number &&
            a.voter_id_number.toLowerCase() === b.voter_id_number.toLowerCase()) {
          matchedFields.push("voter_id");
          totalScore += 100;
        }
        checks++;

        // Name similarity
        const nameSim = similarity(a.full_name, b.full_name);
        if (nameSim > 0.6) {
          matchedFields.push("name");
          totalScore += nameSim * 100;
        }
        checks++;

        // Father name similarity
        if (a.father_name && b.father_name) {
          const fatherSim = similarity(a.father_name, b.father_name);
          if (fatherSim > 0.6) {
            matchedFields.push("father_name");
            totalScore += fatherSim * 100;
          }
          checks++;
        }

        // DOB match
        if (a.date_of_birth && b.date_of_birth && a.date_of_birth === b.date_of_birth) {
          matchedFields.push("dob");
          totalScore += 100;
        }
        checks++;

        // Address similarity
        const addrSim = similarity(a.address, b.address);
        if (addrSim > 0.5) {
          matchedFields.push("address");
          totalScore += addrSim * 100;
        }
        checks++;

        // Gender match
        if (a.gender === b.gender) {
          matchedFields.push("gender");
          totalScore += 100;
        }
        checks++;

        const avgScore = Math.round(totalScore / checks);

        if (avgScore >= 50 && matchedFields.length >= 2) {
          duplicates.push({
            record: {
              full_name: a.full_name,
              father_name: a.father_name,
              voter_id_number: a.voter_id_number,
              date_of_birth: a.date_of_birth,
              address: a.address,
              gender: a.gender,
            },
            duplicateOf: {
              full_name: b.full_name,
              father_name: b.father_name,
              voter_id_number: b.voter_id_number,
              date_of_birth: b.date_of_birth,
              address: b.address,
              gender: b.gender,
            },
            score: avgScore,
            matchedFields,
          });

          flaggedIds.add(b.id);

          // Update DB records
          await supabase
            .from("voter_records")
            .update({
              is_duplicate: true,
              duplicate_of: a.id,
              match_score: avgScore,
              matched_fields: matchedFields,
              status: "flagged",
            })
            .eq("id", b.id);
        }
      }
    }

    // Mark non-duplicates as verified
    const nonDupIds = recordIds.filter((id: string) => !flaggedIds.has(id));
    if (nonDupIds.length > 0) {
      await supabase
        .from("voter_records")
        .update({ status: "verified" })
        .in("id", nonDupIds)
        .eq("status", "pending");
    }

    return new Response(
      JSON.stringify({ duplicates, totalRecords: records.length, duplicateCount: duplicates.length }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error("detect-dataset-duplicates error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
