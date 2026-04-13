import DatasetUpload from "@/components/DatasetUpload";

const UploadPage = () => {
  return (
    <div className="max-w-5xl mx-auto">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-foreground">Upload Dataset</h2>
        <p className="text-muted-foreground text-sm">Upload an Excel file to detect duplicate voter records</p>
      </div>
      <DatasetUpload onComplete={() => {}} />
    </div>
  );
};

export default UploadPage;
