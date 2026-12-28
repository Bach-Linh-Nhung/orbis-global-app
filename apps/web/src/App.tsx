import React, { useState } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/Navbar';
import { AuthModal } from './components/AuthModal';
import { AuraAiModal } from './components/AuraAiModal';
import { CompareModal } from './components/CompareModal';
import { GlobalAutoTranslator } from './components/GlobalAutoTranslator';
import { ExplorePage } from './pages/ExplorePage';
import { PlaceDetailPage } from './pages/PlaceDetailPage';
import { GuidesPage } from './pages/GuidesPage';
import { MapExplorerPage } from './pages/MapExplorerPage';
import { CommunityPage } from './pages/CommunityPage';
import { ProfilePage } from './pages/ProfilePage';
import { MerchantPortalPage } from './pages/MerchantPortalPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { LegalPage } from './pages/LegalPage';

const ToastStack: React.FC = () => {
  const { toasts } = useApp();
  if (toasts.length === 0) return null;
  return (
    <div className="fixed top-16 end-4 z-50 space-y-2 max-w-sm">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`px-4 py-3 rounded-2xl shadow-xl text-xs font-semibold text-white backdrop-blur-md ${
            toast.tone === 'success'
              ? 'bg-emerald-700/95 border border-emerald-400/30'
              : toast.tone === 'error'
              ? 'bg-rose-700/95 border border-rose-400/30'
              : 'bg-stone-950/95 text-amber-100 border border-amber-400/30 dark:bg-zinc-900/95 dark:text-[#F3E1B0] dark:border-[#D4AF37]/40'
          }`}
        >
          {toast.message}
        </div>
      ))}
    </div>
  );
};

export const App: React.FC = () => {
  const [phonePreview, setPhonePreview] = useState(false);

  return (
    <AppProvider>
      <BrowserRouter>
        <AppShell phonePreview={phonePreview} setPhonePreview={setPhonePreview}>
          <Routes>
            <Route path="/" element={<ExplorePage />} />
            <Route path="/place/:slug" element={<PlaceDetailPage />} />
            <Route path="/guides" element={<GuidesPage />} />
            <Route path="/map" element={<MapExplorerPage />} />
            <Route path="/community" element={<CommunityPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/merchant" element={<MerchantPortalPage />} />
            <Route path="/admin" element={<AdminDashboardPage />} />
            <Route path="/legal" element={<LegalPage />} />
          </Routes>
        </AppShell>
        <AuthModal />
        <AuraAiModal />
        <CompareModal />
        <ToastStack />
        <GlobalAutoTranslator />
      </BrowserRouter>
    </AppProvider>
  );
};
export default App;
