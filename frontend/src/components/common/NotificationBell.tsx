import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  Check,
  CheckCheck,
  AlertTriangle,
  Truck,
  Receipt,
  ArrowRight,
} from 'lucide-react';
import { dashboardApi } from '../../api/dashboard';
import { useAuth } from '../../hooks/useAuth';
import type { DashboardAlert } from '../../types';

function alertTargetUrl(alert: DashboardAlert): string {
  if (alert.type === 'pending_purchase') return '/purchases';
  if (alert.type === 'cancelled_sale') return '/sales';
  if (alert.entity_id) return `/products/${alert.entity_id}`;
  return '/alerts';
}

function alertIcon(type: string) {
  if (type === 'pending_purchase') return Truck;
  if (type === 'cancelled_sale') return Receipt;
  return AlertTriangle;
}

export const NotificationBell: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Persistent read notification IDs per user
  const storageKey = `stockiq_read_notifications_${user?.id ?? 'anon'}`;
  const [readIds, setReadIds] = useState<Set<string>>(() => {
    try {
      const stored = localStorage.getItem(storageKey);
      return stored ? new Set(JSON.parse(stored)) : new Set<string>();
    } catch {
      return new Set<string>();
    }
  });

  // Query real alerts from existing dashboard summary endpoint
  const { data: summary } = useQuery({
    queryKey: ['dashboard', 'summary', null, null],
    queryFn: () => dashboardApi.summary(),
    staleTime: 60_000,
  });

  const alerts: DashboardAlert[] = summary?.alerts ?? [];
  const unreadAlerts = alerts.filter((a) => !readIds.has(a.id));
  const unreadCount = unreadAlerts.length;

  // Sync read IDs to local storage
  const persistReadIds = (newSet: Set<string>) => {
    setReadIds(newSet);
    try {
      localStorage.setItem(storageKey, JSON.stringify(Array.from(newSet)));
    } catch {
      // Ignore local storage quota errors
    }
  };

  const markAsRead = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const next = new Set(readIds);
    next.add(id);
    persistReadIds(next);
  };

  const markAllAsRead = () => {
    const next = new Set(readIds);
    alerts.forEach((a) => next.add(a.id));
    persistReadIds(next);
  };

  const handleAlertClick = (alert: DashboardAlert) => {
    markAsRead(alert.id);
    setIsOpen(false);
    navigate(alertTargetUrl(alert));
  };

  // Close dropdown on click outside or Escape
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleEscape);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        title="Notifications"
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 rounded-lg text-on-surface-variant hover:bg-surface-container transition-colors focus:outline-none focus:ring-2 focus:ring-primary/20"
      >
        <Bell className="w-4 h-4 text-slate-700" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white shadow-xs animate-in zoom-in-75">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white border border-slate-200 shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-100"
          role="region"
          aria-label="Notifications panel"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50/50">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-xs text-slate-900">Notifications</span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="text-[11px] font-medium text-sky-600 hover:text-sky-800 flex items-center gap-1"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>

          {/* Alert List */}
          <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-100">
            {alerts.length === 0 ? (
              <div className="p-8 text-center text-slate-400">
                <Check className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                <p className="text-xs font-semibold text-slate-700">All clear</p>
                <p className="text-[11px] text-slate-400 mt-1">
                  No stockouts, reorder alerts, or pending purchase approvals.
                </p>
              </div>
            ) : (
              alerts.slice(0, 10).map((alert) => {
                const isRead = readIds.has(alert.id);
                const Icon = alertIcon(alert.type);

                return (
                  <div
                    key={alert.id}
                    onClick={() => handleAlertClick(alert)}
                    className={`flex items-start gap-3 p-3.5 text-left cursor-pointer transition-colors ${
                      isRead ? 'bg-white opacity-70 hover:opacity-100 hover:bg-slate-50' : 'bg-sky-50/40 hover:bg-sky-50/70'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        alert.severity === 'high'
                          ? 'bg-rose-100 text-rose-700'
                          : alert.severity === 'medium'
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-sky-100 text-sky-700'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`text-[12px] font-semibold truncate ${
                            isRead ? 'text-slate-700 font-medium' : 'text-slate-900'
                          }`}
                        >
                          {alert.title}
                        </span>
                        {!isRead && (
                          <span className="w-2 h-2 rounded-full bg-sky-600 shrink-0" title="Unread" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">{alert.detail}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer View All */}
          <div className="p-2 border-t border-slate-100 bg-slate-50 text-center">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                navigate('/alerts');
              }}
              className="w-full py-1.5 text-[11px] font-semibold text-slate-600 hover:text-slate-900 flex items-center justify-center gap-1"
            >
              View complete alerts cockpit <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
