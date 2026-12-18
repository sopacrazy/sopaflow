import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { Toaster } from "sonner";

// Pages
import LandingPage from "./pages/LandingPage";
import Login from "./pages/Login";
import Register from "./pages/Register";
import ForgotPassword from "./pages/ForgotPassword";
import { PlayerApp } from "./pages/PlayerApp";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { SKIP_AUTH } from "./lib/devConfig";

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Routes */}
          <Route path="/" element={SKIP_AUTH ? <Navigate to="/app" replace /> : <LandingPage />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />

          {/* Protected App Route */}
          <Route 
            path="/app/*" 
            element={
              SKIP_AUTH ? (
                <PlayerApp />
              ) : (
                <ProtectedRoute>
                  <PlayerApp />
                </ProtectedRoute>
              )
            } 
          />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <Toaster theme="dark" position="bottom-right" richColors />
      </BrowserRouter>
    </AuthProvider>
  );
}
