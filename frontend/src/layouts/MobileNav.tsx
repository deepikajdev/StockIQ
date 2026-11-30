import React, { useEffect, useRef } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  Layers,
  ShoppingCart,
  Receipt,
  Truck,
  Users,
  AlertTriangle,
  History,
  BarChart3,
  ShieldAlert,
  Shield,
  KeyRound,
  X,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { cn } from '../utils/format';
import { visibleNavItems } from '../utils/navConfig';

interface MobileNavProps {
  isOpen: boolean;
  onClose: () => void;
}

const iconByHref: Record<string, React.ComponentType<{ className?: string }>> = {
  '/dashboard': LayoutDashboard,
  '/products': Package,
  '/inventory': Layers,
  '/pos': ShoppingCart,
  '/sales': Receipt,
  '/purchases': Truck,
  '/suppliers': Users,
  '/alerts': AlertTriangle,
  '/movements': History,
  '/reports': BarChart3,
  '/role-variants': ShieldAlert,
  '/staff': Shield,
  '/change-password': KeyRound,
};

export const MobileNav: React.FC<MobileNavProps> = ({ isOpen, onClose }) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) onClose();
  }, [location.pathname, isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    closeButtonRef.current?.focus();
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-inverse-surface/40 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <div className="fixed inset-y-0 left-0 w-72 bg-surface-container-lowest shadow-xl flex flex-col justify-between border-r border-outline-variant/30">
        <div className="p-4 flex items-center justify-between border-b border-outline-variant/20">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center text-white">
              <Package className="w-4 h-4 text-white" />
            </div>
            <span className="font-section-title text-[16px] font-bold text-on-surface">
              StockIQ
            </span>
          </div>
          <button
            ref={closeButtonRef}
            onClick={onClose}
            aria-label="Close navigation menu"
            className="h-11 w-11 shrink-0 rounded-lg text-on-surface-variant hover:bg-surface-container focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {visibleNavItems(user?.role).map((item) => {
            const Icon = iconByHref[item.href] ?? Package;
            return (
              <NavLink
                key={item.name}
                to={item.href}
                onClick={onClose}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-[44px] items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-medium transition-colors',
                    isActive
                      ? 'bg-primary-container text-white'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                  )
                }
              >
                <Icon className="w-4 h-4" />
                <span>{item.name}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-outline-variant/20 bg-surface-container-low/40 flex items-center justify-between">
          <div className="flex flex-col">
            <span className="text-[12px] font-medium text-on-surface">
              {user?.full_name}
            </span>
            <span className="text-[11px] text-on-surface-variant capitalize">
              {user?.role}
            </span>
          </div>
          <button
            onClick={logout}
            aria-label="Sign out"
            className="h-11 w-11 shrink-0 rounded-lg text-on-surface-variant hover:text-rose-600"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
