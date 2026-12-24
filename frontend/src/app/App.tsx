import { QueryClientProvider } from "@tanstack/react-query";

import { AuthGate } from "@/app/providers/AuthGate";
import { ImportsSync } from "@/app/providers/ImportsSync";
import { MotionProvider } from "@/app/providers/MotionProvider";
import { queryClient } from "@/app/providers/queryClient";
import { RouterProvider } from "@/app/providers/RouterProvider";
import { SettingsSync } from "@/app/providers/SettingsSync";
import { AppRouter } from "@/app/router";
import { CatLayer } from "@/shared/ui/Cat";
import { ErrorBoundary } from "@/shared/ui/ErrorBoundary";
import { GlobalLoader } from "@/shared/ui/GlobalLoader";
import { PageFooterProvider } from "@/shared/ui/PageFooter";
import { PageHeaderBar, PageHeaderProvider } from "@/shared/ui/PageHeader";
import { Footer } from "@/widgets/Footer";

export default function App() {
    return (
        <MotionProvider>
            <QueryClientProvider client={queryClient}>
                <SettingsSync />
                <CatLayer />
                <RouterProvider>
                    <AuthGate>
                        <ImportsSync />
                        <PageHeaderProvider>
                            <PageFooterProvider>
                                <PageHeaderBar />
                                <ErrorBoundary>
                                    <AppRouter />
                                </ErrorBoundary>
                                <Footer />
                                <GlobalLoader />
                            </PageFooterProvider>
                        </PageHeaderProvider>
                    </AuthGate>
                </RouterProvider>
            </QueryClientProvider>
        </MotionProvider>
    );
}
