import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

interface DashboardExportContextValue {
  forceExpanded: boolean;
  isExporting: boolean;
  beginExport: () => void;
  endExport: () => void;
}

const DashboardExportContext = createContext<DashboardExportContextValue>({
  forceExpanded: false,
  isExporting: false,
  beginExport: () => {},
  endExport: () => {},
});

export function DashboardExportProvider({ children }: { children: ReactNode }) {
  const [isExporting, setIsExporting] = useState(false);
  const beginExport = useCallback(() => setIsExporting(true), []);
  const endExport = useCallback(() => setIsExporting(false), []);

  return (
    <DashboardExportContext.Provider
      value={{
        forceExpanded: isExporting,
        isExporting,
        beginExport,
        endExport,
      }}
    >
      {children}
    </DashboardExportContext.Provider>
  );
}

export function useDashboardExport() {
  return useContext(DashboardExportContext);
}
