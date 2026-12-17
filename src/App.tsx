import React, { useState } from 'react';
import {
  ClipboardList,
  Droplets,
  FileBarChart2,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, setAuthToken } from './api';
import type { BloodGroup, User } from './types';
import { LandingPage } from './pages/LandingPage';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { AdminDashboardPage } from './pages/AdminDashboard';
import { UserDashboardPage } from './pages/UserDashboard';
import { DonorManagementPage } from './pages/DonorManagement';
import { InventoryManagementPage } from './pages/InventoryManagement';
import { BloodRequestsPage } from './pages/BloodRequests';
import { BloodGroupSearchPage } from './pages/BloodGroupSearch';
import { ReportsAnalyticsPage } from './pages/ReportsAnalytics';
import { ProfilePage } from './pages/ProfilePage';

interface NavItem {
  path: string;
  label: string;
  icon: React.ReactNode;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [route, setRoute] = useState<string>(() => {
    const p = window.location.pathname;
    return p && p !== '' ? p : '/';
  });
  const [prefillGroup, setPrefillGroup] = useState<BloodGroup | undefined>(undefined);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  function navigate(path: string, bloodGroup?: BloodGroup) {
    setPrefillGroup(bloodGroup);
    setRoute(path);
    setMobileMenuOpen(false);
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleAuthSuccess(loggedInUser: User) {
    setUser(loggedInUser);
    navigate(loggedInUser.role === 'admin' ? '/admin' : '/dashboard');
  }

  async function handleLogout() {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless
    }
    setAuthToken(null);
    setUser(null);
    navigate('/');
  }

  // Public routes
  if (route === '/') {
    return <LandingPage user={user} onNavigate={navigate} />;
  }
  if (route === '/login') {
    if (user) {
      return <LandingPage user={user} onNavigate={navigate} />;
    }
    return <LoginPage onAuthSuccess={handleAuthSuccess} onNavigate={navigate} />;
  }
  if (route === '/register') {
    if (user) {
      return <LandingPage user={user} onNavigate={navigate} />;
    }
    return <RegisterPage onAuthSuccess={handleAuthSuccess} onNavigate={navigate} />;
  }
  if (route === '/search' && !user) {
    return <BloodGroupSearchPage user={null} onNavigate={navigate} standalone />;
  }

  // Protected routes redirect cleanly to /login if unauthenticated
  if (!user) {
    return <LoginPage onAuthSuccess={handleAuthSuccess} onNavigate={navigate} />;
  }

  const adminNav: NavItem[] = [
    { path: '/admin', label: 'Admin Dashboard', icon: <LayoutDashboard className="h-4 w-4" aria-hidden="true" /> },
    { path: '/donors', label: 'Donor Management', icon: <Users className="h-4 w-4" aria-hidden="true" /> },
    { path: '/inventory', label: 'Blood Inventory', icon: <Droplets className="h-4 w-4" aria-hidden="true" /> },
    { path: '/requests', label: 'Blood Requests', icon: <ClipboardList className="h-4 w-4" aria-hidden="true" /> },
    { path: '/search', label: 'Blood Group Search', icon: <Search className="h-4 w-4" aria-hidden="true" /> },
    { path: '/reports', label: 'Reports & Analytics', icon: <FileBarChart2 className="h-4 w-4" aria-hidden="true" /> },
    { path: '/profile', label: 'Profile', icon: <UserCircle2 className="h-4 w-4" aria-hidden="true" /> },
  ];

  const userNav: NavItem[] = [
    { path: '/dashboard', label: 'My Dashboard', icon: <LayoutDashboard className="h-4 w-4" aria-hidden="true" /> },
    { path: '/search', label: 'Blood Group Search', icon: <Search className="h-4 w-4" aria-hidden="true" /> },
    { path: '/requests', label: 'Blood Requests', icon: <ClipboardList className="h-4 w-4" aria-hidden="true" /> },
    { path: '/profile', label: 'Profile', icon: <UserCircle2 className="h-4 w-4" aria-hidden="true" /> },
  ];

  const navItems = user.role === 'admin' ? adminNav : userNav;

  const pageTitleMap: Record<string, string> = {
    '/admin': 'Admin Dashboard',
    '/dashboard': 'My Dashboard',
    '/donors': 'Donor Management',
    '/inventory': 'Blood Inventory',
    '/requests': 'Blood Requests',
    '/search': 'Blood Group Search',
    '/reports': 'Reports & Analytics',
    '/profile': 'Profile',
  };

  function renderAuthenticatedView() {
    if (user!.role === 'admin') {
      if (route === '/donors') return <DonorManagementPage />;
      if (route === '/inventory') return <InventoryManagementPage />;
      if (route === '/requests') return <BloodRequestsPage user={user!} prefillBloodGroup={prefillGroup} />;
      if (route === '/search') return <BloodGroupSearchPage user={user!} onNavigate={navigate} />;
      if (route === '/reports') return <ReportsAnalyticsPage />;
      if (route === '/profile') return <ProfilePage user={user!} onUserUpdated={setUser} />;
      return <AdminDashboardPage onNavigate={navigate} />;
    }

    // Standard User / Blood Seeker RBAC
    if (route === '/search') return <BloodGroupSearchPage user={user!} onNavigate={navigate} />;
    if (route === '/requests') return <BloodRequestsPage user={user!} prefillBloodGroup={prefillGroup} />;
    if (route === '/profile') return <ProfilePage user={user!} onUserUpdated={setUser} />;
    return <UserDashboardPage user={user!} onNavigate={navigate} />;
  }

  return (
    <div className="flex min-h-screen bg-slate-50/70 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="border-b border-slate-200 px-6 py-5">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="text-left font-display text-lg font-bold tracking-tight text-rose-900"
          >
            Bengaluru Regional Blood Bank
          </button>
          <p className="mt-0.5 text-xs text-slate-500">
            {user.role === 'admin' ? 'Administration Console' : 'Blood Seeker Portal'}
          </p>
        </div>

        <nav className="flex-1 space-y-1 p-4" aria-label="Workspace navigation">
          {navItems.map((item) => {
            const active = route === item.path;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => navigate(item.path)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-rose-50 text-rose-900'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className={active ? 'text-rose-800' : 'text-slate-400'}>{item.icon}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 space-y-2">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
          >
            <Home className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span>Public Landing Page</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-10 flex w-72 flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <span className="font-display text-base font-bold text-rose-900">Bengaluru Regional Blood Bank</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-4">
              {navItems.map((item) => {
                const active = route === item.path;
                return (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => navigate(item.path)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                      active ? 'bg-rose-50 text-rose-900' : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-slate-200 p-4">
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-3.5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="text-sm text-slate-500">
              <span>Portal</span>
              <span className="mx-2" aria-hidden="true">/</span>
              <span className="font-medium text-slate-900">
                {pageTitleMap[route] || (user.role === 'admin' ? 'Admin Dashboard' : 'My Dashboard')}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium text-slate-900">{user.full_name}</p>
              <p className="text-xs text-slate-500">
                {user.role === 'admin' ? 'Administrator' : 'Blood Seeker'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/profile')}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-rose-50 whitespace-nowrap"
            >
              Profile
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-8">
          {renderAuthenticatedView()}
        </main>
      </div>
    </div>
  );
}
