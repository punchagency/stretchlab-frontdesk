import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "sonner";
import "./index.css";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { Home, Login, Rewards, NotFound, AcceptInvite, ErrorPage, ReviewInbox, GoalsPage, ReviewsPage, ClientActionsPage, ClientIntakesPage, OpportunitiesPage, AbleCarePage, MissingRegularsPage } from "./pages";
import { AppLayout } from "./components/shared";
import { useVersionCheck } from "./hooks/useVersionCheck";
import { canAccessAbleCare, getUserInfo } from "./utils/user";
import { FEATURES_ME_QUERY_KEY } from "./hooks/useFeatures";
import { isFeatureOffError } from "./service/features";

const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error) => {
      if (isFeatureOffError(error)) {
        queryClient.invalidateQueries({ queryKey: FEATURES_ME_QUERY_KEY });
      }
    },
  }),
  mutationCache: new MutationCache({
    onError: (error) => {
      if (isFeatureOffError(error)) {
        queryClient.invalidateQueries({ queryKey: FEATURES_ME_QUERY_KEY });
      }
    },
  }),
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => !isFeatureOffError(error) && failureCount < 1,
      staleTime: 3 * 60 * 1000,
    },
  },
});

// Wrapper to run the version check hook at root level
const VersionGuard = ({ children }: { children: React.ReactNode }) => {
  useVersionCheck();
  return <>{children}</>;
};

const AbleCareGuard = ({ children }: { children: React.ReactNode }) => {
  if (!canAccessAbleCare(getUserInfo())) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
};

const router = createBrowserRouter([
  {
    path: "/",
    element: (
      <AppLayout>
        <ClientActionsPage />
      </AppLayout>
    ),
    errorElement: <ErrorPage />,
  },
  {
    path: "/client-actions",
    element: (
      <AppLayout>
        <ClientActionsPage />
      </AppLayout>
    ),
    errorElement: <ErrorPage />,
  },
  {
    path: "/missing-regulars",
    element: (
      <AppLayout>
        <MissingRegularsPage />
      </AppLayout>
    ),
    errorElement: <ErrorPage />,
  },
  {
    path: "/opportunities",
    element: (
      <AppLayout>
        <OpportunitiesPage />
      </AppLayout>
    ),
    errorElement: <ErrorPage />,
  },
  {
    path: "/client-intakes",
    element: (
      <AppLayout>
        <ClientIntakesPage />
      </AppLayout>
    ),
    errorElement: <ErrorPage />,
  },
  {
    path: "/ablecare",
    element: (
      <AbleCareGuard>
        <AppLayout>
          <AbleCarePage />
        </AppLayout>
      </AbleCareGuard>
    ),
    errorElement: <ErrorPage />,
  },
  {
    path: "/first-visits",
    element: (
      <AppLayout>
        <Home />
      </AppLayout>
    ),
    errorElement: <ErrorPage />,
  },
  {
    path: "/goals",
    element: (
      <AppLayout>
        <GoalsPage />
      </AppLayout>
    ),
    errorElement: <ErrorPage />,
  },
  {
    path: "/reviews",
    element: (
      <AppLayout>
        <ReviewsPage />
      </AppLayout>
    ),
    errorElement: <ErrorPage />,
  },
  {
    path: "/intake-conversion",
    element: <Navigate to="/first-visits?tab=performance" replace />,
  },
  {
    path: "/review-inbox",
    element: (
      <AppLayout>
        <ReviewInbox />
      </AppLayout>
    ),
    errorElement: <ErrorPage />,
  },
  {
    path: "/rewards",
    element: (
      <AppLayout>
        <Rewards />
      </AppLayout>
    ),
    errorElement: <ErrorPage />,
  },
  {
    path: "/login",
    element: <Login />,
    errorElement: <ErrorPage />,
  },
  {
    path: "/invitation",
    element: <AcceptInvite />,
    errorElement: <ErrorPage />,
  },
  {
    path: "*",
    element: <NotFound />,
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <VersionGuard>
        <RouterProvider router={router} />
        <Toaster />
      </VersionGuard>
    </QueryClientProvider>
  </StrictMode>
);
