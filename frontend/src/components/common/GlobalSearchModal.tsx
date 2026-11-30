import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  X,
  Package,
  Layers,
  Truck,
  ShoppingCart,
  Receipt,
  ArrowRight,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { api } from '../../api/client';

export interface SearchItem {
  id: string;
  type: 'product' | 'inventory' | 'supplier' | 'purchase' | 'sale';
  title: string;
  subtitle: string;
  url: string;
  badge?: string | null;
}

interface SearchResponse {
  query: string;
  total: number;
  items: SearchItem[];
}

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const TYPE_ICONS: Record<string, React.FC<{ className?: string }>> = {
  product: Package,
  inventory: Layers,
  supplier: Truck,
  purchase: ShoppingCart,
  sale: Receipt,
};

const TYPE_LABELS: Record<string, string> = {
  product: 'Product',
  inventory: 'Inventory',
  supplier: 'Supplier',
  purchase: 'Purchase',
  sale: 'Sale',
};

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({ isOpen, onClose }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceTimer = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setResults([]);
      setError(null);
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Handle escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (results.length > 0 ? (prev - 1 + results.length) % results.length : 0));
      } else if (e.key === 'Enter') {
        if (results.length > 0 && results[selectedIndex]) {
          e.preventDefault();
          handleSelect(results[selectedIndex]);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, results, selectedIndex]);

  const handleQueryChange = (val: string) => {
    setQuery(val);
    setError(null);

    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }

    const trimmed = val.trim();
    if (!trimmed) {
      setResults([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    debounceTimer.current = setTimeout(async () => {
      try {
        const res = await api.get<SearchResponse>(`/search?q=${encodeURIComponent(trimmed)}&limit=6`);
        setResults(res.items || []);
        setSelectedIndex(0);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not fetch search results');
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 220);
  };

  const handleSelect = (item: SearchItem) => {
    onClose();
    navigate(item.url);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4 bg-slate-900/40 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Global search dialog"
    >
      <div
        className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[80vh] animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Bar */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-100">
          <Search className="w-5 h-5 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder="Search products, SKUs, inventory, suppliers, sales, purchases..."
            className="flex-1 bg-transparent text-[14px] text-slate-900 placeholder:text-slate-400 outline-none"
            aria-label="Search across StockIQ"
          />
          {loading && <Loader2 className="w-4 h-4 text-sky-600 animate-spin shrink-0" />}
          {query && !loading && (
            <button
              onClick={() => handleQueryChange('')}
              className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              title="Clear input"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <kbd className="hidden sm:inline-flex items-center gap-0.5 px-2 py-0.5 text-[11px] font-mono text-slate-500 bg-slate-100 rounded border border-slate-200">
            Esc
          </kbd>
        </div>

        {/* Results Container */}
        <div className="overflow-y-auto p-2 divide-y divide-slate-50 min-h-[160px] max-h-[500px]">
          {error && (
            <div className="p-4 m-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {!query && (
            <div className="p-6 text-center text-slate-400">
              <div className="flex justify-center gap-2 mb-2 text-slate-300">
                <Package className="w-5 h-5" />
                <Layers className="w-5 h-5" />
                <Truck className="w-5 h-5" />
                <Receipt className="w-5 h-5" />
              </div>
              <p className="text-xs font-medium text-slate-600">Quick Search across StockIQ</p>
              <p className="text-[11px] text-slate-400 mt-1">
                Type an item name, SKU code, supplier, or transaction # to quickly navigate.
              </p>
            </div>
          )}

          {query && !loading && results.length === 0 && !error && (
            <div className="p-8 text-center text-slate-500">
              <Search className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-xs font-semibold text-slate-700">No matching records found</p>
              <p className="text-[11px] text-slate-400 mt-1">
                No products, inventory items, suppliers, or transactions matched "{query}".
              </p>
            </div>
          )}

          {results.length > 0 && (
            <ul className="space-y-1">
              {results.map((item, idx) => {
                const IconComponent = TYPE_ICONS[item.type] || Package;
                const isSelected = idx === selectedIndex;

                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleSelect(item)}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      className={`w-full flex items-center justify-between p-3 rounded-xl text-left transition-colors ${
                        isSelected ? 'bg-sky-50/80 text-sky-950' : 'hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            isSelected ? 'bg-sky-200/60 text-sky-700' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          <IconComponent className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                              {TYPE_LABELS[item.type]}
                            </span>
                            <span className="text-[13px] font-semibold text-slate-900 truncate">
                              {item.title}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">{item.subtitle}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 pl-3">
                        {item.badge && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                            {item.badge}
                          </span>
                        )}
                        <ArrowRight
                          className={`w-4 h-4 transition-transform ${
                            isSelected ? 'text-sky-600 translate-x-0.5' : 'text-slate-300'
                          }`}
                        />
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer shortcuts */}
        <div className="px-4 py-2 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-white border border-slate-200 rounded text-[10px]">↑</kbd>
              <kbd className="px-1.5 py-0.5 bg-white border border-slate-200 rounded text-[10px]">↓</kbd> to navigate
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-white border border-slate-200 rounded text-[10px]">↵</kbd> to select
            </span>
          </div>
          <span>Tenant Isolated</span>
        </div>
      </div>
    </div>
  );
};
