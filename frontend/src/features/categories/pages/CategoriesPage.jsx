import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Edit2, FolderPlus, FolderTree, Plus, Trash2 } from 'lucide-react';
import { categoriesApi, systemApi } from '../../../api/lifeApi.js';
import { useQueryClient } from '../../../app/providers.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { Input } from '../../../components/ui/Input.jsx';
import { Modal } from '../../../components/ui/Modal.jsx';
import { EmptyState } from '../../../components/ui/EmptyState.jsx';
import { useToast } from '../../../components/ui/Toast.jsx';

const COLOR_PRESETS = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#FDCB6E', '#6C5CE7', '#55EFC4', '#94a3b8'];
const FALLBACK_ICONS = ['🍜', '🚗', '🏠', '🛍️', '🎮', '💊', '📚', '💰', '🎁', '📈', '📦'];

export default function CategoriesPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [type, setType] = useState('EXPENSE');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [parentTarget, setParentTarget] = useState(null);
  const [form, setForm] = useState({ name: '', icon: '🍜', color: '#4ECDC4' });

  const { data: tree = [], isLoading } = useQuery({
    queryKey: ['categories', type, 'tree'],
    queryFn: () => categoriesApi.list({ type, tree: true }),
  });

  const { data: systemIcons = [] } = useQuery({
    queryKey: ['system', 'icons'],
    queryFn: () => systemApi.icons(),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['categories'] });
  };

  const saveMut = useMutation({
    mutationFn: (payload) => {
      if (editing) return categoriesApi.update(editing.id, payload);
      if (parentTarget) return categoriesApi.createChild(parentTarget.id, payload);
      return categoriesApi.create({ ...payload, type });
    },
    onSuccess: () => {
      invalidate();
      setModalOpen(false);
      toast.success(editing ? 'Đã cập nhật danh mục' : 'Đã tạo danh mục');
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteMut = useMutation({
    mutationFn: (id) => categoriesApi.remove(id),
    onSuccess: () => {
      invalidate();
      toast.success('Đã xóa danh mục');
    },
    onError: (err) => toast.error(err.message),
  });

  const openCreateRoot = () => {
    setEditing(null);
    setParentTarget(null);
    setForm({ name: '', icon: type === 'EXPENSE' ? '🍜' : '💰', color: '#4ECDC4' });
    setModalOpen(true);
  };

  const openCreateChild = (parent) => {
    setEditing(null);
    setParentTarget(parent);
    setForm({ name: '', icon: parent.icon || '📦', color: parent.color || '#4ECDC4' });
    setModalOpen(true);
  };

  const openEdit = (cat) => {
    setEditing(cat);
    setParentTarget(null);
    setForm({ name: cat.name, icon: cat.icon || '📦', color: cat.color || '#4ECDC4' });
    setModalOpen(true);
  };

  const iconChoices = systemIcons.length ? systemIcons.map((i) => i.name) : FALLBACK_ICONS;

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-slate-100">Quản lý danh mục</h1>
          <p className="text-sm text-gray-500 dark:text-slate-400">
            Phân loại thu chi cá nhân và tạo danh mục con
          </p>
        </div>
        <Button onClick={openCreateRoot}>
          <Plus className="w-4 h-4" />
          Thêm danh mục
        </Button>
      </header>

      <div className="inline-flex rounded-xl bg-gray-100 dark:bg-slate-800 p-1">
        {[
          ['EXPENSE', 'Danh mục Chi tiêu'],
          ['INCOME', 'Danh mục Thu nhập'],
        ].map(([val, label]) => (
          <button
            key={val}
            type="button"
            onClick={() => setType(val)}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              type === val
                ? 'bg-white dark:bg-slate-900 text-primary-700 dark:text-blue-400 shadow-sm'
                : 'text-gray-600 dark:text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="card py-10 text-center text-sm text-gray-500">Đang tải danh mục...</div>
      ) : tree.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={FolderTree}
            title="Chưa có danh mục nào"
            action={<Button onClick={openCreateRoot}>Thêm danh mục đầu tiên</Button>}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {tree.map((cat) => (
            <div key={cat.id} className="card space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0"
                    style={{ backgroundColor: `${cat.color || '#94a3b8'}22` }}
                  >
                    {cat.icon || '📦'}
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-gray-900 dark:text-slate-100 truncate">
                      {cat.name}
                    </p>
                    <p className="text-xs text-gray-400">
                      {cat.children?.length ?? 0} danh mục con
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    variant="ghost"
                    className="px-2 py-1.5 text-xs"
                    title="Thêm danh mục con"
                    onClick={() => openCreateChild(cat)}
                  >
                    <FolderPlus className="w-4 h-4" />
                  </Button>
                  <Button variant="ghost" className="px-2 py-1.5 text-xs" onClick={() => openEdit(cat)}>
                    <Edit2 className="w-4 h-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    className="px-2 py-1.5 text-xs text-red-600 hover:bg-red-50"
                    onClick={() => deleteMut.mutate(cat.id)}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>

              {cat.children?.length > 0 && (
                <div className="pl-4 border-l-2 border-gray-100 dark:border-slate-800 space-y-1.5">
                  {cat.children.map((child) => (
                    <div
                      key={child.id}
                      className="flex items-center justify-between gap-2 py-1 px-2 rounded-lg bg-gray-50 dark:bg-slate-800/60 text-sm"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <span>{child.icon || '•'}</span>
                        <span className="truncate">{child.name}</span>
                      </span>
                      <span className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEdit(child)}
                          className="p-1 text-gray-400 hover:text-gray-700"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteMut.mutate(child.id)}
                          className="p-1 text-gray-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editing
            ? 'Sửa danh mục'
            : parentTarget
              ? `Thêm danh mục con cho "${parentTarget.name}"`
              : `Thêm danh mục ${type === 'EXPENSE' ? 'Chi tiêu' : 'Thu nhập'}`
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMut.mutate(form);
          }}
          className="space-y-4"
        >
          <Input
            label="Tên danh mục *"
            required
            containerClassName="mb-0"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          />
          <div>
            <label className="label-text">Biểu tượng</label>
            <div className="flex flex-wrap gap-2">
              {iconChoices.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, icon: ic }))}
                  className={`w-9 h-9 rounded-lg border text-lg flex items-center justify-center ${
                    form.icon === ic ? 'border-primary-600 bg-primary-50' : 'border-gray-200'
                  }`}
                >
                  {ic}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="label-text">Màu sắc</label>
            <div className="flex flex-wrap gap-2">
              {COLOR_PRESETS.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, color: col }))}
                  className={`w-7 h-7 rounded-full border-2 ${
                    form.color === col ? 'border-gray-900 scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: col }}
                />
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={saveMut.isPending}>
              {saveMut.isPending ? 'Đang lưu...' : 'Lưu'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
