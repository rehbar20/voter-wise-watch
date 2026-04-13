import { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { VoterRecord } from "@/types/voter";
import { AlertTriangle, CheckCircle, Search } from "lucide-react";
import { Input } from "@/components/ui/input";

const ResultsPage = () => {
  const [records, setRecords] = useState<VoterRecord[]>([]);
  const [search, setSearch] = useState("");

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

  const duplicates = records.filter((r) => r.is_duplicate);
  const suspicious = records.filter(
    (r) => !r.is_duplicate && (r.status === "flagged" || (r.match_score !== null && r.match_score > 40 && r.match_score < 70))
  );
  const clean = records.filter((r) => !r.is_duplicate && r.status !== "flagged" && !(r.match_score !== null && r.match_score > 40));

  const filterBySearch = (list: VoterRecord[]) =>
    list.filter(
      (r) =>
        r.full_name.toLowerCase().includes(search.toLowerCase()) ||
        r.voter_id_number.toLowerCase().includes(search.toLowerCase())
    );

  const RecordRow = ({ record, type }: { record: VoterRecord; type: "duplicate" | "suspicious" | "clean" }) => (
    <tr
      className={`border-t transition-colors ${
        type === "duplicate"
          ? "bg-destructive/5 hover:bg-destructive/10"
          : type === "suspicious"
          ? "bg-warning/5 hover:bg-warning/10"
          : "hover:bg-muted/50"
      }`}
    >
      <td className="p-3">
        {record.photo_url ? (
          <img src={record.photo_url} alt={record.full_name} className="h-8 w-8 rounded-full object-cover" />
        ) : (
          <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center text-xs font-medium text-muted-foreground">
            {record.full_name.charAt(0)}
          </div>
        )}
      </td>
      <td className="p-3 font-medium">{record.full_name}</td>
      <td className="p-3 font-mono text-xs">{record.voter_id_number}</td>
      <td className="p-3 text-sm">{record.address?.slice(0, 40)}</td>
      <td className="p-3">
        {type === "duplicate" ? (
          <Badge className="bg-destructive text-destructive-foreground border-0">
            Duplicate {record.match_score ? `(${record.match_score}%)` : ""}
          </Badge>
        ) : type === "suspicious" ? (
          <Badge className="bg-warning text-warning-foreground border-0">Suspicious</Badge>
        ) : (
          <Badge className="bg-safe text-safe-foreground border-0">Clean</Badge>
        )}
      </td>
    </tr>
  );

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Anomaly Detection Results</h2>
        <p className="text-muted-foreground text-sm">Duplicate and suspicious voter record analysis</p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-l-4 border-l-destructive">
          <CardContent className="pt-4 pb-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              <div>
                <p className="text-2xl font-bold">{duplicates.length}</p>
                <p className="text-xs text-muted-foreground">Duplicate Records</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-warning">
          <CardContent className="pt-4 pb-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-warning" />
              <div>
                <p className="text-2xl font-bold">{suspicious.length}</p>
                <p className="text-xs text-muted-foreground">Suspicious Entries</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-safe">
          <CardContent className="pt-4 pb-3">
            <div className="flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-safe" />
              <div>
                <p className="text-2xl font-bold">{clean.length}</p>
                <p className="text-xs text-muted-foreground">Clean Records</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input placeholder="Search by name or voter ID..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
      </div>

      {/* Duplicates */}
      {filterBySearch(duplicates).length > 0 && (
        <Card className="border-destructive/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              Duplicate Records ({filterBySearch(duplicates).length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="rounded-md border overflow-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted">
                  <tr>
                    <th className="p-3 text-left font-medium">Photo</th>
                    <th className="p-3 text-left font-medium">Name</th>
                    <th className="p-3 text-left font-medium">Voter ID</th>
                    <th className="p-3 text-left font-medium">Address</th>
                    <th className="p-3 text-left font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filterBySearch(duplicates).map((r) => (
                    <RecordRow key={r.id} record={r} type="duplicate" />
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Suspicious */}
      {filterBySearch(suspicious).length > 0 && (
        <Card className="border-warning/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2 text-warning">
              <AlertTriangle className="h-5 w-5" />
              Suspicious Entries ({filterBySearch(suspicious).length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="rounded-md border overflow-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted">
                  <tr>
                    <th className="p-3 text-left font-medium">Photo</th>
                    <th className="p-3 text-left font-medium">Name</th>
                    <th className="p-3 text-left font-medium">Voter ID</th>
                    <th className="p-3 text-left font-medium">Address</th>
                    <th className="p-3 text-left font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filterBySearch(suspicious).map((r) => (
                    <RecordRow key={r.id} record={r} type="suspicious" />
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Clean */}
      {records.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-muted-foreground">No records yet. Upload a dataset or add records to see results.</p>
          </CardContent>
        </Card>
      )}

      {records.length > 0 && duplicates.length === 0 && suspicious.length === 0 && (
        <Card>
          <CardContent className="py-8 text-center">
            <CheckCircle className="h-12 w-12 text-safe mx-auto mb-3" />
            <p className="text-lg font-medium">All Records Clean</p>
            <p className="text-sm text-muted-foreground">No duplicates or suspicious entries found among {records.length} records.</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default ResultsPage;
