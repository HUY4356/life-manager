import { useState, useEffect } from 'react';
import { ShieldAlert, Clock, Trash2 } from 'lucide-react';
import {
  getConflicts,
  removeMutations,
  removeConflicts,
  clearConflicts,
} from '../../lib/offlineDb.js';
import { Modal } from './Modal.jsx';
import { Button } from './Button.jsx';
import { EmptyState } from './EmptyState.jsx';
import { useToast } from './Toast.jsx';

const STATUS_LABEL = {
  400: 'Yêu cầu không hợp lệ',
  403: 'Không có quyền truy cập',
  404: 'Không tìm thấy tài nguyên',
  409: 'Xung đột dữ liệu',
  422: 'Lỗi xác thực dữ liệu',
  429: 'Quá nhiều yêu cầu',
};

function labelFor(status) {
  if (status && STATUS_LABEL[status]) return STATUS_LABEL[status];
  return status ? `Lỗi ${status}` : 'Lỗi không xác định';
}

function errorPreview(error) {
  if (!error) return '';
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

export function ConflictManager({ open, onClose }) {
  const [conflicts, setConflicts] = useState([]);
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  useEffect(() => {
    if (!open) return;
    load();
  }, [open]);

  async function load() {
    setLoading(true);
    try {
      const list = await getConflicts();
      setConflicts(list);
    } finally {
      setLoading(false);
    }
  }

  async function dismissOne(id) {
    await removeMutations([id]);
    await removeConflicts([id]);
    setConflicts((prev) => prev.filter((c) => c.clientMutationId !== id));
    toast.success('Đã hủy thao tác bị từ chối');
  }

  async function retryLater(id) {
    // Giữ nguyên thao tác trong outbox để lần sync sau thử lại, chỉ xóa khỏi danh sách xung đột.
    await removeConflicts([id]);
    setConflicts((prev) => prev.filter((c) => c.clientMutationId !== id));
    toast.info('Sẽ thử lại ở lần đồng bộ tiếp theo');
  }

  async function dismissAll() {
    const ids = conflicts.map((c) => c.clientMutationId);
    await removeMutations(ids);
    await clearConflicts();
    setConflicts([]);
    toast.success('Đã hủy tất cả thao tác bị từ chối');
  }

  if (!open) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Quản lý xung đột đồng bộ"
      subtitle="Các thao tác dưới đây bị server từ chối. Bạn có thể giữ lại để xem lại, hủy thay đổi, hoặc để thử lại sau."
      size="lg"
    >
      {loading ? (
        <div className="flex items-center justify-center py-12 text-sm text-gray-500">
          <Clock className="w-5 h-5 mr-2 animate-spin text-gray-400" />
          Đang tải...
        </div>
      ) : conflicts.length === 0 ? (
        <EmptyState
          title="Không có xung đột"
          subtitle="Tất cả thao tác offline đã được đồng bộ thành công."
        />
      ) : (
        <div className="space-y-2 max-h-[52vh] overflow-y-auto pr-2">
          {conflicts.map((c) => (
            <div
              key={c.clientMutationId}
              className="border border-gray-200 dark:border-slate-800 rounded-xl p-3 bg-gray-50 dark:bg-slate-950"
            >
              <div className="flex items-start justify-between gap-2 mb-1">
                <div className="flex items-center gap-1.5 text-sm font-medium text-gray-900 dark:text-slate-100">
                  <ShieldAlert className="w-4 h-5 text-amber-500 shrink-0" />
                  <span className="truncate min-w-0">{c.method} {c.path}</span>
                </div>
                <span
                  className="text-[10px] font-semibold uppercase tracking-wider bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-300 px-2 py-0.5 rounded"
                >
                  {labelFor(c.statusCode)}
                </span>
              </div>
              <p className="text-xs text-gray-600 dark:text-slate-400 break-all mb-3">
                {errorPreview(c.error) || 'Không có chi tiết lỗi từ server.'}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => retryLater(c.clientMutationId)}
                  className="text-xs text-primary-600 dark:text-[#6FBF73] hover:underline px-2 py-1"
                >
                  Thử lại sau
                </button>
                <button
                  type="button"
                  onClick={() => dismissOne(c.clientMutationId)}
                  className="text-xs text-gray-600 dark:text-slate-400 hover:underline px-2 py-1"
                >
                  Hủy thay đổi
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      {conflicts.length > 0 && (
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={dismissAll}
            className="text-xs text-red-600 dark:text-red-400 hover:underline px-2 py-1"
          >
            Hủy tất cả
          </button>
          <Button type="button" onClick={onClose}>
            Đóng
          </Button>
        </div>
      )}
    </Modal>
  );
}
