export interface VoterRecord {
  id: string;
  full_name: string;
  father_name: string | null;
  date_of_birth: string | null;
  address: string;
  gender: string;
  voter_id_number: string;
  photo_url: string | null;
  is_duplicate: boolean;
  duplicate_of: string | null;
  match_score: number | null;
  matched_fields: string[] | null;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface DuplicateMatch {
  record: VoterRecord;
  score: number;
  matchedFields: string[];
}
