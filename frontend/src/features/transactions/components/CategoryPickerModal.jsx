import { useMemo, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronUp, Search, Star, X } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal.jsx';
import { CategoryIcon } from '../../../lib/categoryIconRegistry.jsx';

export function CategoryPickerModal({
  open,
  onClose,
  type,
  onChangeType,
  categories,
  selectedId,
  favoriteIds,
  onToggleFavorite,
  onSelect,
}) {
  const [search, setSearch] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState({});

  const normalizedSearch = search.trim().toLowerCase();

  const { favorites, groups } = useMemo(() => {
    const byType = (categories || []).filter((c) => c.type === type);
    const matches = (cat) =>
      !normalizedSearch || String(cat.name || '').toLowerCase().includes(normalizedSearch);

    const favList = byType.filter((c) => favoriteIds.includes(c.id) && matches(c));

    const byId = new Map(byType.map((c) => [c.id, c]));
    const childrenByParent = new Map();
    const standalone = [];

    for (const cat of byType) {
      if (cat.parentId && byId.has(cat.parentId)) {
        const list = childrenByParent.get(cat.parentId) || [];
        list.push(cat);
        childrenByParent.set(cat.parentId, list);
      } else if (!cat.parentId) {
        // Check if this parent has any children
        const hasChildren = byType.some((other) => other.parentId === cat.id);
        if (!hasChildren) standalone.push(cat);
      } else {
        standalone.push(cat);
      }
    }

    const builtGroups = [];
    for (const cat of byType) {
      if (!cat.parentId && childrenByParent.has(cat.id)) {
        const items = [cat, ...(childrenByParent.get(cat.id) || [])].filter(matches);
        if (items.length > 0) {
          builtGroups.push({ id: cat.id, name: cat.name, parent: cat, items });
        }
      }
    }

    const filteredStandalone = standalone.filter(matches);
    if (filteredStandalone.length > 0) {
      builtGroups.push({
        id: 'standalone',
        name: builtGroups.length > 0 ? 'Hạng mục khác' : type === 'EXPENSE' ? 'Danh mục chi' : 'Danh mục thu',
        parent: filteredStandalone[0],
        items: filteredStandalone,
      });
    }

    return { favorites: favList, groups: builtGroups };
  }, [categories, type, normalizedSearch, favoriteIds]);

  const toggleGroup = (id) => {
    setCollapsedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      hideHeader
      noPadding
      size="md"
      panelClassName="bg-[#F9FCF9] dark:bg-slate-950"
    >
      <div className="flex flex-col max-h-[88vh]">
        {/* Header bar */}
        <div className="bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center justify-between px-4 py-3.5">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-xl text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                aria-label="Quay lại"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Chọn hạng mục
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Đóng"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Chi tiền / Thu tiền Tabs */}
          <div className="grid grid-cols-2 border-b border-slate-100 dark:border-slate-800">
            {[
              ['EXPENSE', 'Chi tiền'],
              ['INCOME', 'Thu tiền'],
            ].map(([val, label]) => {
              const active = type === val;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => onChangeType(val)}
                  className={`py-2.5 text-sm font-semibold relative transition-colors ${
                    active
                      ? 'text-[#228B22] dark:text-[#6FBF73]'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  {label}
                  {active && (
                    <span className="absolute bottom-0 left-6 right-6 h-0.5 rounded-full bg-[#228B22]" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Search input */}
          <div className="px-4 py-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm kiếm theo tên"
                className="w-full pl-9 pr-3 py-2 text-sm rounded-xl bg-[#F4F8F4] dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#228B22]/30"
              />
            </div>
          </div>
        </div>

        {/* Scrollable category groups */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {favorites.length > 0 && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-3.5">
              <p className="text-xs font-semibold italic text-slate-400 mb-2.5">Hay dùng</p>
              <div className="grid grid-cols-4 gap-2">
                {favorites.slice(0, 8).map((cat) => (
                  <CategoryTile
                    key={`fav-${cat.id}`}
                    category={cat}
                    selected={selectedId === cat.id}
                    isFavorite
                    onToggleFavorite={() => onToggleFavorite(cat.id)}
                    onSelect={() => {
                      onSelect(cat);
                      onClose();
                    }}
                  />
                ))}
              </div>
            </div>
          )}

          {groups.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-8 text-center text-sm text-slate-400">
              Không tìm thấy hạng mục phù hợp.
            </div>
          ) : (
            groups.map((group) => {
              const collapsed = Boolean(collapsedGroups[group.id]);
              return (
                <section
                  key={group.id}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 bg-[#F9FCF9] dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-800"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <CategoryIcon category={group.parent} size="xs" />
                      <span className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                        {group.name}
                      </span>
                    </span>
                    {collapsed ? (
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                    ) : (
                      <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                  </button>

                  {!collapsed && (
                    <div className="p-3 grid grid-cols-4 gap-2">
                      {group.items.map((cat) => (
                        <CategoryTile
                          key={cat.id}
                          category={cat}
                          selected={selectedId === cat.id}
                          isFavorite={favoriteIds.includes(cat.id)}
                          onToggleFavorite={() => onToggleFavorite(cat.id)}
                          onSelect={() => {
                            onSelect(cat);
                            onClose();
                          }}
                        />
                      ))}
                    </div>
                  )}
                </section>
              );
            })
          )}
        </div>
      </div>
    </Modal>
  );
}

function CategoryTile({ category, selected, isFavorite, onToggleFavorite, onSelect }) {
  return (
    <div className="relative group">
      <button
        type="button"
        onClick={onSelect}
        className={`w-full flex flex-col items-center gap-1.5 p-2 rounded-2xl transition-all text-center ${
          selected
            ? 'bg-[#EAF6EB] ring-2 ring-[#228B22] dark:bg-[#1B2A1C]/70'
            : 'hover:bg-[#F4F8F4] dark:hover:bg-slate-800/70'
        }`}
      >
        <CategoryIcon category={category} size="md" favorite={isFavorite} />
        <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200 line-clamp-2 leading-tight">
          {category.name}
        </span>
      </button>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleFavorite?.();
        }}
        title={isFavorite ? 'Bỏ khỏi mục hay dùng' : 'Thêm vào mục hay dùng'}
        className={`absolute top-1 right-1 p-1 rounded-full opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity ${
          isFavorite ? 'opacity-100' : ''
        }`}
      >
        <Star
          className={`w-3 h-3 ${
            isFavorite
              ? 'fill-[#228B22] text-[#228B22]'
              : 'text-slate-300 hover:text-[#228B22]'
          }`}
        />
      </button>
    </div>
  );
}
