export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="empty-state px-4">
      {Icon && (
        <div className="w-12 h-12 rounded-full bg-gray-100 dark:bg-slate-800 flex items-center justify-center mb-3 text-gray-400">
          <Icon className="w-6 h-6" />
        </div>
      )}
      {title && <p className="text-sm font-medium text-gray-700 dark:text-slate-300">{title}</p>}
      {description && <p className="text-xs text-gray-500 dark:text-slate-400 mt-1 max-w-sm">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
