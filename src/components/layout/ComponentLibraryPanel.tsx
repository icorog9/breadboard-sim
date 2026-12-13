import React, { useMemo } from 'react';
import {
  BatteryCharging,
  CircuitBoard,
  Cpu,
  Lightbulb,
  Plus,
  Search,
  Sliders,
  Sparkles,
  ToggleLeft,
  Waves,
  X,
} from 'lucide-react';
import { COMPONENT_CATALOG, COMPONENT_CATEGORIES } from '@/catalog/componentCatalog';
import type { ComponentCategory } from '@/types/circuit';
import { useCircuitStore } from '@/store/useCircuitStore';
import { useUIStore } from '@/store/useUIStore';
import { StatusBadge } from '@/components/common/StatusBadge';

interface ComponentLibraryPanelProps {
  compact?: boolean;
  onSelectComplete?: () => void;
}

const CATEGORY_ICONS: Record<ComponentCategory, React.ReactNode> = {
  'analog-core': <Sparkles className="h-3.5 w-3.5" />,
  'basic-passive': <Sliders className="h-3.5 w-3.5" />,
  semiconductors: <Waves className="h-3.5 w-3.5" />,
  'ics-opamps': <Cpu className="h-3.5 w-3.5" />,
  power: <BatteryCharging className="h-3.5 w-3.5" />,
  'input-sensors': <ToggleLeft className="h-3.5 w-3.5" />,
  output: <Lightbulb className="h-3.5 w-3.5" />,
  boards: <CircuitBoard className="h-3.5 w-3.5" />,
};

export const ComponentLibraryPanel: React.FC<ComponentLibraryPanelProps> = ({
  compact = false,
  onSelectComplete,
}) => {
  const { addComponent } = useCircuitStore();
  const {
    searchQuery,
    setSearchQuery,
    activeCategory,
    setActiveCategory,
    selectedCatalogId,
    placingCatalogId,
    selectCatalogItem,
    setPlacingCatalogId,
    setSelectedEntity,
    recentCatalogIds,
  } = useUIStore();

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return COMPONENT_CATALOG.filter((item) => {
      const matchesCategory =
        activeCategory === 'all' ||
        (activeCategory === 'analog-core' ? item.isLabCore : item.category === activeCategory);
      if (!matchesCategory) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.shortName.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.packageType.toLowerCase().includes(q)
      );
    });
  }, [activeCategory, searchQuery]);

  const recentItems = useMemo(
    () =>
      recentCatalogIds
        .map((id) => COMPONENT_CATALOG.find((c) => c.id === id))
        .filter((item): item is NonNullable<typeof item> => Boolean(item)),
    [recentCatalogIds],
  );

  const handleStartPlacement = (id: string) => {
    const item = COMPONENT_CATALOG.find((c) => c.id === id);
    selectCatalogItem(id);
    if (item && item.pins.length > 0) {
      setPlacingCatalogId(id);
    }
    onSelectComplete?.();
  };

  const handleQuickAdd = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    selectCatalogItem(id);
    const placed = addComponent(id);
    if (placed) {
      setSelectedEntity({ kind: 'component', id: placed.id });
      setPlacingCatalogId(null);
      onSelectComplete?.();
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--bg-main)]">
      {/* Search Bar */}
      <div className="shrink-0 border-b border-[var(--border-subtle)] p-2.5">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--text-secondary)]" />
          <input
            id="component-library-search"
            name="component-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="2N3904, 2N5458, LM741C 검색..."
            aria-label="부품 검색"
            className="h-8 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] pl-8 pr-7 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--color-primary)] focus:bg-[var(--bg-main)] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="검색어 지우기"
              className="absolute right-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Category Filter Pills */}
        <div className="thin-scroll mt-2 flex gap-1 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            className={`shrink-0 rounded-[8px] px-2 py-1 text-[11px] font-medium transition-colors ${
              activeCategory === 'all'
                ? 'bg-[var(--color-primary)] text-white'
                : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            전체
          </button>
          {COMPONENT_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              className={`inline-flex shrink-0 items-center gap-1 rounded-[8px] px-2 py-1 text-[11px] font-medium transition-colors ${
                activeCategory === cat.id
                  ? 'bg-[var(--color-primary)] text-white'
                  : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {CATEGORY_ICONS[cat.id]}
              <span>{cat.shortLabel}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Library Content */}
      <div className="thin-scroll flex-1 overflow-y-auto p-2.5">
        {/* Recent Components */}
        {!searchQuery && activeCategory === 'all' && recentItems.length > 0 && (
          <div className="mb-3">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                최근 부품
              </span>
              <span className="text-[10px] text-[var(--text-secondary)]">클릭하여 배치</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {recentItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleStartPlacement(item.id)}
                  className={`rounded-[8px] border px-2 py-1 text-[11px] font-medium transition-colors ${
                    placingCatalogId === item.id
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
                      : selectedCatalogId === item.id
                        ? 'border-[var(--color-primary)] bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  {item.shortName}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Component List */}
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
            부품 라이브러리 ({filteredItems.length})
          </span>
          <span className="text-[10px] text-[var(--text-secondary)]">+ 즉시 배치</span>
        </div>

        <div className={compact ? 'grid grid-cols-2 gap-1.5' : 'flex flex-col gap-1.5'}>
          {filteredItems.map((item) => {
            const isPlacing = placingCatalogId === item.id;
            const isSelected = selectedCatalogId === item.id;
            const canPlace = item.pins.length > 0;
            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => handleStartPlacement(item.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleStartPlacement(item.id);
                  }
                }}
                className={`group flex w-full cursor-pointer flex-col rounded-[10px] border p-2.5 text-left transition-colors ${
                  isPlacing
                    ? 'border-[var(--color-primary)] bg-[var(--bg-active-soft)]'
                    : isSelected
                      ? 'border-[var(--color-primary)]/60 bg-[var(--bg-active-softer)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-main)] hover:bg-[var(--bg-secondary)]'
                }`}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    {item.name}
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
                    {item.isLabCore ? (
                      <StatusBadge variant="core">필수</StatusBadge>
                    ) : item.implementationStatus === 'extension-phase-5' ? (
                      <StatusBadge variant="not-implemented">확장</StatusBadge>
                    ) : null}
                  </div>
                </div>
                <p className="mt-1 line-clamp-2 text-[11px] leading-4 text-[var(--text-secondary)]">
                  {item.description}
                </p>
                <div className="mt-2 flex items-center justify-between text-[10px] text-[var(--text-secondary)] tabular-nums">
                  <span className="uppercase">{item.packageType}</span>
                  {canPlace ? (
                    <button
                      type="button"
                      onClick={(e) => handleQuickAdd(e, item.id)}
                      aria-label={`${item.shortName} 보드에 즉시 배치`}
                      className="inline-flex items-center gap-0.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-main)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-primary)] hover:border-[var(--color-primary)] hover:bg-[var(--bg-active-soft)]"
                    >
                      <Plus className="h-3 w-3" />
                      <span>배치</span>
                    </button>
                  ) : (
                    <span>Phase 5</span>
                  )}
                </div>
              </div>
            );
          })}

          {filteredItems.length === 0 && (
            <div className="col-span-full rounded-[10px] border border-dashed border-[var(--border-strong)] p-4 text-center text-xs text-[var(--text-secondary)]">
              검색 조건에 맞는 부품이 없습니다.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
