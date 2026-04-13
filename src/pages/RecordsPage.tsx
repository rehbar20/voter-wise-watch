import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { VoterRecord } from "@/types/voter";
import VoterDashboard from "@/components/VoterDashboard";
import DuplicateComparison from "@/components/DuplicateComparison";

const RecordsPage = () => {
  const [records, setRecords] = useState<VoterRecord[]>([]);
  const [comparisonRecord, setComparisonRecord] = useState<VoterRecord | null>(null);
  const [matchedRecord, setMatchedRecord] = useState<VoterRecord | null>(null);

  const fetchRecords = useCallback(async () => {
    const { data } = await supabase
      .from("voter_records")
      .select("*")
      .order("created_at", { ascending: false });
    if (data) setRecords(data as unknown as VoterRecord[]);
  }, []);

  useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

  const handleViewComparison = async (record: VoterRecord) => {
    setComparisonRecord(record);
    if (record.duplicate_of) {
      const { data } = await supabase
        .from("voter_records")
        .select("*")
        .eq("id", record.duplicate_of)
        .single();
      if (data) setMatchedRecord(data as unknown as VoterRecord);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <div className="mb-2">
        <h2 className="text-2xl font-bold text-foreground">All Records</h2>
        <p className="text-muted-foreground text-sm">Browse, search, and manage voter records</p>
      </div>

      {comparisonRecord && matchedRecord && (
        <DuplicateComparison
          record={comparisonRecord}
          matchedRecord={matchedRecord}
          onClose={() => {
            setComparisonRecord(null);
            setMatchedRecord(null);
          }}
        />
      )}

      <VoterDashboard
        records={records}
        onRefresh={fetchRecords}
        onViewComparison={handleViewComparison}
      />
    </div>
  );
};

export default RecordsPage;
