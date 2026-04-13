import { useState, useRef } from "react";
import * as XLSX from "xlsx";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Upload, FileSpreadsheet, Loader2, CheckCircle, AlertTriangle, XCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

interface DatasetUploadProps {
  onComplete: () => void;
}

interface ParsedRow {
  voter_id: string;
  voter_name: string;
  father_name: string;
  address: string;
  dob: string;
}

interface DuplicateResult {
  record: ParsedRow;
  duplicateOf: ParsedRow;
  score: number;
  matchedFields: string[];
}

const REQUIRED_COLUMNS = ["voter_id", "voter_name", "father_name", "address", "dob"];
const ACCEPTED_EXTENSIONS = [".xlsx", ".xls", ".csv"];

const DatasetUpload = ({ onComplete }: DatasetUploadProps) => {
  const [file, setFile] = useState<File | null>(null);
  const [parsing, setParsing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [parsedRows, setParsedRows] = useState<ParsedRow[]>([]);
  const [duplicates, setDuplicates] = useState<DuplicateResult[]>([]);
  const [step, setStep] = useState<"upload" | "preview" | "results">("upload");
  const [columnErrors, setColumnErrors] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const mapHeaderName = (h: string): string | null => {
    const lower = h.toLowerCase().trim();
    if (lower === "voter_id" || lower === "voter id" || lower === "voterid" || lower.includes("epic")) return "voter_id";
    if (lower === "voter_name" || lower === "voter name" || lower === "name" || lower === "full name" || lower === "full_name") return "voter_name";
    if (lower === "father_name" || lower === "father name" || lower.includes("father") || lower === "f/o" || lower === "s/o" || lower === "d/o") return "father_name";
    if (lower === "address" || lower === "addr") return "address";
    if (lower === "dob" || lower.includes("birth") || lower.includes("date of birth") || lower === "date_of_birth") return "dob";
    return null;
  };

  const parseFile = (jsonRows: Record<string, any>[]): { rows: ParsedRow[]; missing: string[] } => {
    if (jsonRows.length === 0) return { rows: [], missing: REQUIRED_COLUMNS };

    const firstRow = jsonRows[0];
    const headerMapping: Record<string, string> = {};
    Object.keys(firstRow).forEach((key) => {
      const mapped = mapHeaderName(key);
      if (mapped) headerMapping[key] = mapped;
    });

    const foundColumns = new Set(Object.values(headerMapping));
    const missing = REQUIRED_COLUMNS.filter((c) => !foundColumns.has(c));

    if (missing.length > 0) return { rows: [], missing };

    const rows: ParsedRow[] = [];
    for (const row of jsonRows) {
      const parsed: any = { voter_id: "", voter_name: "", father_name: "", address: "", dob: "" };
      Object.entries(headerMapping).forEach(([excelCol, field]) => {
        const val = row[excelCol];
        if (val !== undefined && val !== null) parsed[field] = String(val).trim();
      });
      if (parsed.voter_id || parsed.voter_name) rows.push(parsed);
    }
    return { rows, missing: [] };
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;

    const ext = "." + selected.name.split(".").pop()?.toLowerCase();
    if (!ACCEPTED_EXTENSIONS.includes(ext)) {
      toast({ title: "Invalid File", description: "Please upload .xlsx, .xls, or .csv file.", variant: "destructive" });
      return;
    }

    setFile(selected);
    setParsing(true);
    setColumnErrors([]);

    try {
      const buffer = await selected.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      const sheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[sheetName];
      const jsonRows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet);

      const { rows, missing } = parseFile(jsonRows);

      if (missing.length > 0) {
        setColumnErrors(missing);
        toast({
          title: "Missing Required Columns",
          description: `The following columns are missing: ${missing.join(", ")}`,
          variant: "destructive",
        });
        setParsing(false);
        return;
      }

      if (rows.length === 0) {
        toast({ title: "No Data Found", description: "The file contains no valid rows.", variant: "destructive" });
        setParsing(false);
        return;
      }

      setParsedRows(rows);
      setStep("preview");
      toast({ title: "File Parsed", description: `Found ${rows.length} valid records.` });
    } catch {
      toast({ title: "Error", description: "Failed to parse the file.", variant: "destructive" });
    }
    setParsing(false);
  };

  const uploadAndDetect = async () => {
    setUploading(true);
    setProgress(0);

    try {
      const batchSize = 50;
      const insertedIds: string[] = [];

      for (let i = 0; i < parsedRows.length; i += batchSize) {
        const batch = parsedRows.slice(i, i + batchSize).map((r) => ({
          full_name: r.voter_name || "Unknown",
          father_name: r.father_name || null,
          date_of_birth: r.dob || null,
          address: r.address || "N/A",
          gender: "other",
          voter_id_number: r.voter_id || "N/A",
        }));

        const { data, error } = await supabase.from("voter_records").insert(batch).select("id");
        if (error) throw error;
        if (data) insertedIds.push(...data.map((d) => d.id));

        setProgress(Math.round(((i + batchSize) / parsedRows.length) * 50));
      }

      toast({ title: "Records Uploaded", description: `${insertedIds.length} records saved. Detecting duplicates...` });

      setUploading(false);
      setDetecting(true);
      setProgress(50);

      const { data: result, error: detectError } = await supabase.functions.invoke("detect-dataset-duplicates", {
        body: { recordIds: insertedIds },
      });

      if (detectError) {
        toast({ title: "Detection Partial", description: "Records uploaded but duplicate detection encountered an error." });
      } else {
        setDuplicates(result?.duplicates || []);
        toast({
          title: result?.duplicates?.length > 0 ? "⚠️ Duplicates Found!" : "✅ No Duplicates",
          description: `Found ${result?.duplicates?.length || 0} potential duplicate pairs.`,
          variant: result?.duplicates?.length > 0 ? "destructive" : "default",
        });
      }

      setProgress(100);
      setStep("results");
      onComplete();
    } catch (err: any) {
      toast({ title: "Error", description: err.message || "Upload failed", variant: "destructive" });
    } finally {
      setUploading(false);
      setDetecting(false);
    }
  };

  const reset = () => {
    setFile(null);
    setParsedRows([]);
    setDuplicates([]);
    setStep("upload");
    setProgress(0);
    setColumnErrors([]);
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <div className="space-y-4">
      {step === "upload" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-primary" />
              Upload Voter Dataset
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="border-2 border-dashed rounded-lg p-8 text-center hover:border-primary transition-colors">
              <Upload className="h-10 w-10 mx-auto mb-3 text-muted-foreground" />
              <p className="text-sm text-muted-foreground mb-1">
                Upload a CSV or Excel file with voter records
              </p>
              <p className="text-xs text-muted-foreground mb-4">
                Required columns: <strong>voter_id, voter_name, father_name, address, dob</strong>
              </p>
              <label className="inline-block">
                <Button variant="outline" asChild disabled={parsing}>
                  <span>
                    {parsing ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <FileSpreadsheet className="h-4 w-4 mr-1" />}
                    {parsing ? "Parsing..." : "Choose File"}
                  </span>
                </Button>
                <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" onChange={handleFileSelect} className="hidden" />
              </label>
              {file && <p className="mt-2 text-sm text-primary font-medium">{file.name}</p>}
            </div>

            {columnErrors.length > 0 && (
              <div className="bg-destructive/10 border border-destructive/30 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <XCircle className="h-5 w-5 text-destructive" />
                  <p className="font-medium text-destructive">Missing Required Columns</p>
                </div>
                <ul className="text-sm text-destructive space-y-1">
                  {columnErrors.map((col) => (
                    <li key={col}>• <code className="bg-destructive/10 px-1 rounded">{col}</code></li>
                  ))}
                </ul>
              </div>
            )}

            <div className="bg-muted rounded-md p-4">
              <p className="text-sm font-medium mb-2">Expected CSV/Excel Format:</p>
              <div className="overflow-x-auto">
                <table className="text-xs border-collapse w-full">
                  <thead>
                    <tr className="bg-background">
                      <th className="border p-2 text-left font-semibold">voter_id</th>
                      <th className="border p-2 text-left font-semibold">voter_name</th>
                      <th className="border p-2 text-left font-semibold">father_name</th>
                      <th className="border p-2 text-left font-semibold">address</th>
                      <th className="border p-2 text-left font-semibold">dob</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border p-2 font-mono">ABC1234567</td>
                      <td className="border p-2">Rahul Kumar</td>
                      <td className="border p-2">Suresh Kumar</td>
                      <td className="border p-2">123 MG Road, Delhi</td>
                      <td className="border p-2">1990-05-15</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {step === "preview" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-primary" />
              Dataset Preview — {parsedRows.length} Records
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-md border overflow-auto max-h-[400px]">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-muted">
                  <tr>
                    <th className="text-left p-2 font-medium">#</th>
                    <th className="text-left p-2 font-medium">Voter ID</th>
                    <th className="text-left p-2 font-medium">Name</th>
                    <th className="text-left p-2 font-medium">Father Name</th>
                    <th className="text-left p-2 font-medium">Address</th>
                    <th className="text-left p-2 font-medium">DOB</th>
                  </tr>
                </thead>
                <tbody>
                  {parsedRows.slice(0, 100).map((r, i) => (
                    <tr key={i} className="border-t hover:bg-muted/50 transition-colors">
                      <td className="p-2 text-muted-foreground">{i + 1}</td>
                      <td className="p-2 font-mono text-xs">{r.voter_id}</td>
                      <td className="p-2">{r.voter_name}</td>
                      <td className="p-2">{r.father_name || "—"}</td>
                      <td className="p-2 max-w-[200px] truncate">{r.address || "—"}</td>
                      <td className="p-2">{r.dob || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {parsedRows.length > 100 && (
                <p className="p-2 text-center text-xs text-muted-foreground">
                  Showing first 100 of {parsedRows.length} rows
                </p>
              )}
            </div>

            <div className="flex gap-3">
              <Button onClick={uploadAndDetect} disabled={uploading || detecting}>
                {uploading || detecting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {detecting ? "Detecting Duplicates..." : "Uploading..."}
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4" />
                    Upload & Detect Duplicates
                  </>
                )}
              </Button>
              <Button variant="outline" onClick={reset} disabled={uploading || detecting}>
                Cancel
              </Button>
            </div>

            {(uploading || detecting) && (
              <div className="space-y-1">
                <Progress value={progress} className="h-2" />
                <p className="text-xs text-muted-foreground">
                  {progress < 50 ? "Uploading records..." : "Running duplicate detection..."}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {step === "results" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {duplicates.length > 0 ? (
                <AlertTriangle className="h-5 w-5 text-duplicate" />
              ) : (
                <CheckCircle className="h-5 w-5 text-safe" />
              )}
              Detection Results — {duplicates.length} Duplicate Pairs Found
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {duplicates.length === 0 ? (
              <div className="text-center py-8">
                <CheckCircle className="h-12 w-12 text-safe mx-auto mb-3" />
                <p className="text-lg font-medium">No Duplicates Detected</p>
                <p className="text-sm text-muted-foreground">All {parsedRows.length} records appear to be unique.</p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[500px] overflow-auto">
                {duplicates.map((d, i) => (
                  <div key={i} className="border border-duplicate rounded-lg p-4 bg-duplicate/5">
                    <div className="flex items-center justify-between mb-3 flex-wrap gap-1">
                      <span className="text-sm font-semibold text-duplicate">
                        Duplicate Pair #{i + 1} — {d.score}% Match
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Matched: {d.matchedFields.join(", ")}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                      <div className="bg-background rounded p-3 border">
                        <p className="font-medium text-xs text-muted-foreground mb-1">Record A</p>
                        <p><strong>{d.record.voter_name}</strong></p>
                        {d.record.father_name && <p className="text-muted-foreground">F/o: {d.record.father_name}</p>}
                        <p className="font-mono text-xs">{d.record.voter_id}</p>
                        <p className="text-xs text-muted-foreground">{d.record.address}</p>
                      </div>
                      <div className="bg-background rounded p-3 border">
                        <p className="font-medium text-xs text-muted-foreground mb-1">Record B</p>
                        <p><strong>{d.duplicateOf.voter_name}</strong></p>
                        {d.duplicateOf.father_name && <p className="text-muted-foreground">F/o: {d.duplicateOf.father_name}</p>}
                        <p className="font-mono text-xs">{d.duplicateOf.voter_id}</p>
                        <p className="text-xs text-muted-foreground">{d.duplicateOf.address}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <Button variant="outline" onClick={reset}>
              Upload Another Dataset
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default DatasetUpload;
