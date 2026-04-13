import { Shield, Bell } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface AppHeaderProps {
  duplicateCount: number;
}

const AppHeader = ({ duplicateCount }: AppHeaderProps) => {
  return (
    <header className="gov-header px-6 py-4 shadow-md">
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Shield className="h-8 w-8" />
          <div>
            <h1 className="text-xl font-bold tracking-tight">Voter ID Anomaly Detection</h1>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="relative">
            <Bell className="h-5 w-5" />
            {duplicateCount > 0 && (
              <Badge className="absolute -top-2 -right-2 h-5 w-5 flex items-center justify-center p-0 bg-duplicate text-duplicate-foreground text-xs border-0">
                {duplicateCount}
              </Badge>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

export default AppHeader;
