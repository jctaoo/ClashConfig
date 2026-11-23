import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { AppHeader } from "@/client/components/AppHeader";
import { TechnicalGrid } from "@/client/components/TechnicalGrid";
import { Toaster } from "@/client/components/ui/sonner";
import { setupGuidePath } from "@/client/lib/setup-guide";
import { HomePage } from "@/client/pages/home/HomePage";
import { SetupGuidePage } from "@/client/pages/setup-guide/SetupGuidePage";
import { useSetupGuideStore } from "@/client/stores/setup-guide-store";

function Layout() {
  const guideCompleted = useSetupGuideStore((state) => state.completion !== null);
  if (!guideCompleted) {
    return <Navigate to={setupGuidePath} replace />;
  }

  return (
    <div className="relative isolate min-h-dvh w-full">
      <TechnicalGrid className="h-[50dvh]" />
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl px-4 pt-7 pb-12 sm:px-8 sm:pt-10 lg:pt-12">
        <Outlet />
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" storageKey="clashconfig:theme">
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
        </Route>
        <Route path={setupGuidePath} element={<SetupGuidePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster richColors position="bottom-right" />
    </ThemeProvider>
  );
}
