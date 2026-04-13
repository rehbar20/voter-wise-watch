import VoterForm from "@/components/VoterForm";

const AddRecordPage = () => {
  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-foreground">Add Voter Record</h2>
        <p className="text-muted-foreground text-sm">Manually add a voter record and check for duplicates</p>
      </div>
      <VoterForm onRecordAdded={() => {}} />
    </div>
  );
};

export default AddRecordPage;
