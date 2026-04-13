import { useState, useEffect, useCallback } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { VoterRecord } from "@/types/voter";
import { Users, AlertTriangle, CheckCircle, Clock } from "lucide-react";

const Dashboard = () => {
  const [records, setRecords] = useState<VoterRecord[]>([]);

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

  const stats = {
    total: records.length,
    duplicates: records.filter((r) => r.is_duplicate).length,
    verified: records.filter((r) => r.status === "verified").length,
    pending: records.filter((r) => r.status === "pending").length,
  };

  const statCards = [
    { label: "Total Records", value: stats.total, icon: Users, color: "text-primary" },
    { label: "Duplicates Found", value: stats.duplicates, icon: AlertTriangle, color: "text-duplicate" },
    { label: "Verified", value: stats.verified, icon: CheckCircle, color: "text-safe" },
    { label: "Pending", value: stats.pending, icon: Clock, color: "text-warning" },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Dashboard</h2>
        <p className="text-muted-foreground text-sm">Voter ID Anomaly Detection — Overview</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((stat) => (
          <Card key={stat.label} className="shadow-sm hover:shadow-md transition-shadow">
            <CardContent className="pt-6 pb-4 px-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-3xl font-bold text-foreground">{stat.value}</p>
                  <p className="text-sm text-muted-foreground mt-1">{stat.label}</p>
                </div>
                <div className={`p-3 rounded-xl bg-muted ${stat.color}`}>
                  <stat.icon className="h-6 w-6" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Recent Activity */}
      <Card className="shadow-sm">
        <CardContent className="pt-6">
          <h3 className="font-semibold text-foreground mb-4">Recent Activity</h3>
          {records.length === 0 ? (
            <p className="text-muted-foreground text-sm text-center py-8">No records yet. Upload a dataset or add records manually.</p>
          ) : (
            <div className="rounded-md border overflow-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted">
                  <tr>
                    <th className="text-left p-3 font-medium">Name</th>
                    <th className="text-left p-3 font-medium">Voter ID</th>
                    <th className="text-left p-3 font-medium">Status</th>
                    <th className="text-left p-3 font-medium">Added</th>
                  </tr>
                </thead>
                <tbody>
                  {records.slice(0, 10).map((r) => (
                    <tr key={r.id} className={`border-t transition-colors hover:bg-muted/50 ${r.is_duplicate ? "bg-destructive/5" : ""}`}>
                      <td className="p-3 font-medium">{r.full_name}</td>
                      <td className="p-3 font-mono text-xs">{r.voter_id_number}</td>
                      <td className="p-3">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                          r.is_duplicate
                            ? "bg-destructive/10 text-destructive"
                            : r.status === "verified"
                            ? "bg-safe/10 text-safe"
                            : "bg-muted text-muted-foreground"
                        }`}>
                          {r.is_duplicate ? "Duplicate" : r.status}
                        </span>
                      </td>
                      <td className="p-3 text-muted-foreground text-xs">
                        {new Date(r.created_at).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default Dashboard;
