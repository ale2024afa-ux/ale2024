import { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuthPage } from './components/Auth';
import { Layout } from './components/Layout';
import { Home } from './pages/Home';
import { Trade } from './pages/Trade';
import { WalletPage } from './pages/Wallet';
import { Invest } from './pages/Invest';
import { History } from './pages/History';
import { Profile } from './pages/Profile';
import { Admin } from './pages/Admin';
import { DownloadPage } from './pages/Download';

function AppContent() {
  const { user, loading } = useAuth();
  const [currentPage, setCurrentPage] = useState('home');

  useEffect(() => {
    if (user) {
      setCurrentPage('home');
    }
  }, [user]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-emerald-500 border-t-transparent" />
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  const renderPage = () => {
    switch (currentPage) {
      case 'home':
        return <Home onNavigate={setCurrentPage} />;
      case 'trade':
        return <Trade />;
      case 'wallet':
        return <WalletPage />;
      case 'invest':
        return <Invest />;
      case 'history':
        return <History />;
      case 'profile':
        return <Profile />;
      case 'admin':
        return <Admin />;
      case 'download':
        return <DownloadPage />;
      default:
        return <Home onNavigate={setCurrentPage} />;
    }
  };

  return (
    <Layout currentPage={currentPage} onNavigate={setCurrentPage}>
      {renderPage()}
    </Layout>
  );
}

function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
