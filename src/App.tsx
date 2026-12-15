import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.tsx';
import { LanguageProvider } from './context/LanguageContext.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { ProtectedRoute } from './components/ProtectedRoute.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { SignUpPage } from './pages/SignUpPage.tsx';
import { DashboardOverviewPage } from './pages/DashboardOverviewPage.tsx';
import { GeneratePortfolioPage } from './pages/GeneratePortfolioPage.tsx';
import { ProfileEditorPage } from './pages/ProfileEditorPage.tsx';
import { SkillsManagerPage } from './pages/SkillsManagerPage.tsx';
import { ProjectsManagerPage } from './pages/ProjectsManagerPage.tsx';
import { AIAssistantPage } from './pages/AIAssistantPage.tsx';
import { GitHubIntegrationPage } from './pages/GitHubIntegrationPage.tsx';
import { PortfolioTemplatesPage } from './pages/PortfolioTemplatesPage.tsx';
import { PortfolioCustomizePage } from './pages/PortfolioCustomizePage.tsx';
import { LivePreviewPage } from './pages/LivePreviewPage.tsx';
import { PublicPortfolioPage } from './pages/PublicPortfolioPage.tsx';
import { PrintPage } from './pages/PrintPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { PlansPage } from './pages/PlansPage.tsx';
import { GuidedStartPage } from './pages/GuidedStartPage.tsx';
import { CvPage } from './pages/CvPage.tsx';
import { MyPortfoliosPage } from './pages/MyPortfoliosPage.tsx';

export default function App() {
  return (
    <LanguageProvider>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
          <Routes>
            {/* Public Pages */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignUpPage />} />
            <Route path="/p/:slug" element={<PublicPortfolioPage />} />
            <Route path="/print/:slug" element={<PrintPage />} />
            <Route path="/cv/:slug" element={<CvPage />} />

            {/* Protected Dashboard Pages */}
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <DashboardOverviewPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/portfolios"
              element={
                <ProtectedRoute>
                  <MyPortfoliosPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/generate"
              element={
                <ProtectedRoute>
                  <GeneratePortfolioPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/start"
              element={
                <ProtectedRoute>
                  <GuidedStartPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/profile"
              element={
                <ProtectedRoute>
                  <ProfileEditorPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/skills"
              element={
                <ProtectedRoute>
                  <SkillsManagerPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/projects"
              element={
                <ProtectedRoute>
                  <ProjectsManagerPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/ai"
              element={
                <ProtectedRoute>
                  <AIAssistantPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/github"
              element={
                <ProtectedRoute>
                  <GitHubIntegrationPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/templates"
              element={
                <ProtectedRoute>
                  <PortfolioTemplatesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/customize"
              element={
                <ProtectedRoute>
                  <PortfolioCustomizePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/preview"
              element={
                <ProtectedRoute>
                  <LivePreviewPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/settings"
              element={
                <ProtectedRoute>
                  <SettingsPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/dashboard/plans"
              element={
                <ProtectedRoute>
                  <PlansPage />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
    </LanguageProvider>
  );
}


