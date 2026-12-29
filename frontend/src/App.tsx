import { QueryClientProvider } from "@tanstack/react-query";
import { lazy } from "react";
import { BrowserRouter, Link, Route, Routes } from "react-router";
import { Toaster } from "@/components/base/toast/toast";
import { EmptyState } from "./components/Feedback";
import { LoginPage, RegisterPage } from "./features/auth/AuthPage";
import { ForgotPasswordPage, ResetPasswordPage } from "./features/auth/PasswordPages";
import { PrivateRoute, PublicOnlyRoute } from "./features/auth/RouteGuards";
import { EditCampaignPage, NewCampaignPage } from "./features/campaigns/CampaignFormPage";
import { CampaignPage } from "./features/campaigns/CampaignPage";
import { CampaignsPage } from "./features/campaigns/CampaignsPage";
import { DashboardPage } from "./features/dashboard/DashboardPage";
import { FailedEmailsPage } from "./features/failed/FailedEmailsPage";
import { RecipientsPage } from "./features/recipients/RecipientsPage";
import { SettingsPage } from "./features/settings/SettingsPage";
import { AppLayout } from "./layouts/AppLayout";
import { queryClient } from "./lib/queryClient";

// Loaded when needed: the chart library is large.
const AnalyticsPage = lazy(async () => ({
  default: (await import("./features/analytics/AnalyticsPage")).AnalyticsPage,
}));

const NotFoundPage = () => (
  <EmptyState title="Page not found">
    <Link to="/" className="link">
      Go to the dashboard
    </Link>
  </EmptyState>
);

export const App = () => (
  <QueryClientProvider client={queryClient}>
    <BrowserRouter>
      <Routes>
        <Route element={<PublicOnlyRoute />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        </Route>
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route element={<PrivateRoute />}>
          <Route element={<AppLayout />}>
            <Route index element={<DashboardPage />} />
            <Route path="/campaigns" element={<CampaignsPage />} />
            <Route path="/campaigns/new" element={<NewCampaignPage />} />
            <Route path="/campaigns/:id" element={<CampaignPage />} />
            <Route path="/campaigns/:id/edit" element={<EditCampaignPage />} />
            <Route path="/recipients" element={<RecipientsPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/failed" element={<FailedEmailsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
    <Toaster />
  </QueryClientProvider>
);
