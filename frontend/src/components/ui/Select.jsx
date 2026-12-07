import { forwardRef } from 'react';

export const Select = forwardRef(
  ({ className = '', containerClassName = 'mb-4', label, error, children, ...props }, ref) => (
    <div className={containerClassName}>
      {label && <label className="label-text">{label}</label>}
      <select
        ref={ref}
        className={`input-field ${error ? 'border-red-400 focus:ring-red-400' : ''} ${className}`}
        {...props}
      >
        {children}
      </select>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  ),
);
Select.displayName = 'Select';
