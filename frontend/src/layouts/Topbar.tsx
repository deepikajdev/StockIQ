import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Shield, KeyRound, Menu } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { GlobalSearchModal } from '../components/common/GlobalSearchModal';
import { NotificationBell } from '../components/common/NotificationBell';

interface TopbarProps {
  onToggleMobileNav?: () => void;
}

export const Topbar: React.FC<TopbarProps> = ({ onToggleMobileNav }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  return (
    <>
      <header className="sticky top-0 z-30 h-16 bg-surface-container-lowest border-b border-outline-variant/30 px-4 md:px-6 flex items-center justify-between shadow-[0_1px_4px_rgba(0,0,0,0.02)]">
        {/* Mobile Hamburger Button */}
        <div className="flex items-center gap-3">
          <button
            onClick={onToggleMobileNav}
            aria-label="Open navigation menu"
            className="lg:hidden h-11 w-11 shrink-0 rounded-lg text-on-surface-variant hover:bg-surface-container focus:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors flex items-center justify-center"
          >
            <Menu className="h-5 w-5" />
          </button>

          {/* Global Search Bar Trigger */}
          <button
            type="button"
            onClick={() => setIsSearchOpen(true)}
            aria-label="Open global search (Ctrl+K)"
            className="hidden sm:flex items-center gap-2 h-9 w-64 md:w-80 px-3 rounded-lg bg-surface-container-low border border-outline-variant/30 text-on-surface-variant cursor-pointer hover:bg-surface-container transition-colors text-left"
          >
            <Search className="w-4 h-4 text-on-surface-variant shrink-0" />
            <span className="font-body-default text-[13px] flex-1 truncate text-outline">
              Quick search products, SKUs, actions...
            </span>
            <kbd className="hidden md:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono bg-surface-container-highest text-on-surface-variant rounded border border-outline-variant/40 shadow-2xs">
              Ctrl K
            </kbd>
          </button>
        </div>

        {/* Right Tools & User Info */}
        <div className="flex items-center gap-2 md:gap-3">
          {/* Functional Notification Bell */}
          <NotificationBell />

          <div className="h-5 w-px bg-outline-variant/40 mx-1" />

          <button
            title="Change password"
            aria-label="Change password"
            onClick={() => navigate('/change-password')}
            className="h-11 w-11 rounded-lg text-on-surface-variant hover:bg-surface-container transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary flex items-center justify-center"
          >
            <KeyRound className="w-4 h-4" />
          </button>

          {/* User Role Badge */}
          <div className="flex items-center gap-2 pl-1">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-container-high text-on-surface-variant font-overline text-[11px] font-semibold uppercase tracking-wider">
              <Shield className="w-3 h-3 text-secondary" />
              <span>{user?.role || 'Staff'}</span>
            </span>
          </div>
        </div>
      </header>

      {/* Global Search Modal */}
      <GlobalSearchModal isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
    </>
  );
};
