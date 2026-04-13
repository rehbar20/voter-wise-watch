CREATE TABLE public.voter_records (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  full_name TEXT NOT NULL,
  date_of_birth DATE NOT NULL,
  address TEXT NOT NULL,
  gender TEXT NOT NULL CHECK (gender IN ('male', 'female', 'other')),
  voter_id_number TEXT NOT NULL,
  photo_url TEXT,
  is_duplicate BOOLEAN NOT NULL DEFAULT false,
  duplicate_of UUID REFERENCES public.voter_records(id) ON DELETE SET NULL,
  match_score NUMERIC(5,2) DEFAULT 0,
  matched_fields JSONB DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'flagged', 'rejected')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.voter_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view voter records" ON public.voter_records FOR SELECT USING (true);
CREATE POLICY "Anyone can insert voter records" ON public.voter_records FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can update voter records" ON public.voter_records FOR UPDATE USING (true);
CREATE POLICY "Anyone can delete voter records" ON public.voter_records FOR DELETE USING (true);

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_voter_records_updated_at
  BEFORE UPDATE ON public.voter_records
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO storage.buckets (id, name, public) VALUES ('voter-photos', 'voter-photos', true);

CREATE POLICY "Anyone can view voter photos" ON storage.objects FOR SELECT USING (bucket_id = 'voter-photos');
CREATE POLICY "Anyone can upload voter photos" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'voter-photos');
CREATE POLICY "Anyone can update voter photos" ON storage.objects FOR UPDATE USING (bucket_id = 'voter-photos');
CREATE POLICY "Anyone can delete voter photos" ON storage.objects FOR DELETE USING (bucket_id = 'voter-photos');