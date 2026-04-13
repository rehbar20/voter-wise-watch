import { useState, useRef, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { UserPlus, Loader2, Upload, X, User } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

interface VoterFormProps {
  onRecordAdded: () => void;
}

const VoterForm = ({ onRecordAdded }: VoterFormProps) => {
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    full_name: "",
    father_name: "",
    address: "",
    gender: "",
    voter_id_number: "",
    date_of_birth: "",
  });

  const age = useMemo(() => {
    if (!form.date_of_birth) return null;
    const dob = new Date(form.date_of_birth);
    const today = new Date();
    let a = today.getFullYear() - dob.getFullYear();
    const m = today.getMonth() - dob.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) a--;
    return a >= 0 ? a : null;
  }, [form.date_of_birth]);

  const validateVoterId = (id: string): boolean => /^[A-Z0-9]{6,20}$/i.test(id);

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast({ title: "Invalid file", description: "Please select an image file.", variant: "destructive" });
      return;
    }
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const removePhoto = () => {
    setPhotoFile(null);
    setPhotoPreview(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateVoterId(form.voter_id_number)) {
      toast({ title: "Invalid Voter ID", description: "Voter ID must be 6-20 alphanumeric characters.", variant: "destructive" });
      return;
    }

    setLoading(true);

    try {
      let photo_url: string | null = null;

      if (photoFile) {
        const ext = photoFile.name.split(".").pop();
        const path = `${crypto.randomUUID()}.${ext}`;
        const { error: uploadError } = await supabase.storage.from("voter-photos").upload(path, photoFile);
        if (uploadError) throw uploadError;
        const { data: urlData } = supabase.storage.from("voter-photos").getPublicUrl(path);
        photo_url = urlData.publicUrl;
      }

      const { data: newRecord, error: insertError } = await supabase
        .from("voter_records")
        .insert({
          ...form,
          date_of_birth: form.date_of_birth || null,
          photo_url,
        })
        .select()
        .single();

      if (insertError) throw insertError;

      setChecking(true);
      try {
        const { data: checkResult, error: checkError } = await supabase.functions.invoke("check-duplicates", {
          body: { recordId: newRecord.id },
        });

        if (checkError) {
          toast({ title: "Record Added", description: "Record saved but duplicate check failed." });
        } else if (checkResult?.isDuplicate) {
          toast({
            title: "⚠️ Potential Duplicate Detected!",
            description: `${checkResult.matchScore}% match found. Check results for details.`,
            variant: "destructive",
          });
        } else {
          toast({ title: "Record Added", description: "No duplicates detected. Record verified." });
        }
      } catch {
        toast({ title: "Record Added", description: "Record saved. Duplicate check will run in background." });
      }

      setForm({ full_name: "", father_name: "", address: "", gender: "", voter_id_number: "", date_of_birth: "" });
      removePhoto();
      onRecordAdded();
    } catch (err: any) {
      toast({ title: "Error", description: err.message || "Failed to add record", variant: "destructive" });
    } finally {
      setLoading(false);
      setChecking(false);
    }
  };

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UserPlus className="h-5 w-5 text-primary" />
          Add Voter Record
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="voter_id">Voter ID Number *</Label>
              <Input
                id="voter_id"
                value={form.voter_id_number}
                onChange={(e) => setForm({ ...form, voter_id_number: e.target.value.toUpperCase() })}
                placeholder="e.g., ABC1234567"
                required
                maxLength={20}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="full_name">Voter Name *</Label>
              <Input
                id="full_name"
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                placeholder="Enter voter's full name"
                required
                maxLength={100}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="father_name">Father's Name</Label>
              <Input
                id="father_name"
                value={form.father_name}
                onChange={(e) => setForm({ ...form, father_name: e.target.value })}
                placeholder="Enter father's name"
                maxLength={100}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="dob">Date of Birth</Label>
              <Input
                id="dob"
                type="date"
                value={form.date_of_birth}
                onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="age">Age</Label>
              <Input
                id="age"
                value={age !== null ? `${age} years` : "—"}
                readOnly
                className="bg-muted cursor-not-allowed"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="gender">Gender *</Label>
              <Select value={form.gender} onValueChange={(v) => setForm({ ...form, gender: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Select gender" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="male">Male</SelectItem>
                  <SelectItem value="female">Female</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="address">Address *</Label>
            <Textarea
              id="address"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="Enter full address"
              required
              maxLength={500}
              rows={2}
            />
          </div>

          <Button type="submit" disabled={loading || !form.gender} className="w-full">
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {checking ? "Checking for duplicates..." : "Adding record..."}
              </>
            ) : (
              <>
                <UserPlus className="h-4 w-4" />
                Add & Check for Duplicates
              </>
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
};

export default VoterForm;
