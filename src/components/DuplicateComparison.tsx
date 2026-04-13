import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { X, AlertTriangle } from "lucide-react";
import { VoterRecord } from "@/types/voter";

interface DuplicateComparisonProps {
  record: VoterRecord;
  matchedRecord: VoterRecord | null;
  onClose: () => void;
}

const DuplicateComparison = ({ record, matchedRecord, onClose }: DuplicateComparisonProps) => {
  if (!matchedRecord) return null;

  const matchedFields = (record.matched_fields as string[]) || [];

  const fields: { label: string; key: string; valueA: string; valueB: string }[] = [
    { label: "Full Name", key: "name", valueA: record.full_name, valueB: matchedRecord.full_name },
    { label: "Date of Birth", key: "dob", valueA: record.date_of_birth, valueB: matchedRecord.date_of_birth },
    { label: "Address", key: "address", valueA: record.address, valueB: matchedRecord.address },
    { label: "Gender", key: "gender", valueA: record.gender, valueB: matchedRecord.gender },
    { label: "Voter ID", key: "voter_id", valueA: record.voter_id_number, valueB: matchedRecord.voter_id_number },
  ];

  return (
    <Card className="border-duplicate border-2">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-duplicate">
            <AlertTriangle className="h-5 w-5" />
            Duplicate Comparison — {record.match_score}% Match
          </CardTitle>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-4">
          {/* Photos side by side */}
          <div className="text-center">
            <p className="text-sm font-medium mb-2 text-muted-foreground">New Record</p>
            {record.photo_url ? (
              <img src={record.photo_url} alt={record.full_name} className="h-32 w-32 rounded-lg object-cover mx-auto border" />
            ) : (
              <div className="h-32 w-32 rounded-lg bg-muted mx-auto flex items-center justify-center text-3xl font-bold text-muted-foreground">
                {record.full_name.charAt(0)}
              </div>
            )}
          </div>
          <div className="text-center">
            <p className="text-sm font-medium mb-2 text-muted-foreground">Existing Record</p>
            {matchedRecord.photo_url ? (
              <img src={matchedRecord.photo_url} alt={matchedRecord.full_name} className="h-32 w-32 rounded-lg object-cover mx-auto border" />
            ) : (
              <div className="h-32 w-32 rounded-lg bg-muted mx-auto flex items-center justify-center text-3xl font-bold text-muted-foreground">
                {matchedRecord.full_name.charAt(0)}
              </div>
            )}
          </div>
        </div>

        <div className="rounded-md border overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-muted">
                <th className="text-left p-3 font-medium">Field</th>
                <th className="text-left p-3 font-medium">New Record</th>
                <th className="text-left p-3 font-medium">Existing Record</th>
                <th className="text-center p-3 font-medium">Match</th>
              </tr>
            </thead>
            <tbody>
              {fields.map((f) => {
                const isMatched = matchedFields.includes(f.key);
                return (
                  <tr key={f.key} className={isMatched ? "bg-duplicate/5" : ""}>
                    <td className="p-3 font-medium">{f.label}</td>
                    <td className={`p-3 ${isMatched ? "text-duplicate font-semibold" : ""}`}>{f.valueA}</td>
                    <td className={`p-3 ${isMatched ? "text-duplicate font-semibold" : ""}`}>{f.valueB}</td>
                    <td className="p-3 text-center">
                      {isMatched ? (
                        <Badge className="bg-duplicate text-duplicate-foreground border-0 text-xs">Match</Badge>
                      ) : (
                        <Badge variant="secondary" className="text-xs">Diff</Badge>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
};

export default DuplicateComparison;
