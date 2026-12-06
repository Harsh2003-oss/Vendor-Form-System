import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Toaster } from 'sonner'
import { AdminLayout } from '@/components/layout/AdminLayout'
import { SetupRequiredScreen } from '@/components/SetupRequiredScreen'
import { LoadingSpinner } from '@/components/ui/loading-spinner'
import { AuthProvider, useAuth } from '@/contexts/AuthContext'
import { isSupabaseConfigured } from '@/lib/supabase'
import { AnalyticsPage } from '@/pages/AnalyticsPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { FormBuilderPage } from '@/pages/FormBuilderPage'
import { LoginPage } from '@/pages/LoginPage'
import { MyFormsPage } from '@/pages/MyFormsPage'
import { PublicFormPage } from '@/pages/PublicFormPage'
import { ResponseDetailPage } from '@/pages/ResponseDetailPage'
import { ResponsesPage } from '@/pages/ResponsesPage'

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()

  if (loading) {
    return <LoadingSpinner fullScreen label="Loading admin workspace..." />
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  return <>{children}</>
}

export function App() {
  if (!isSupabaseConfigured) {
    return <SetupRequiredScreen />
  }

  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Vendor Assessment Route (no authentication required) */}
          <Route path="/form/:token" element={<PublicFormPage />} />

          {/* Admin Login */}
          <Route path="/login" element={<LoginPage />} />

          {/* Protected Admin Routes */}
          <Route
            element={
              <ProtectedRoute>
                <AdminLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/forms" element={<MyFormsPage />} />
            <Route path="/forms/new" element={<FormBuilderPage />} />
            <Route path="/forms/:formId/edit" element={<FormBuilderPage />} />
            <Route path="/responses" element={<ResponsesPage />} />
            <Route path="/responses/:submissionId" element={<ResponseDetailPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
          </Route>

          {/* Default Redirect */}
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
        <Toaster position="top-right" richColors closeButton />
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App

