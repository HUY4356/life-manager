import { forwardRef } from 'react';

export const Input = forwardRef(
  ({ className = '', containerClassName = 'mb-4', label, error, type = 'text', ...props }, ref) => (
    <div className={containerClassName}>
      {label && <label className="label-text">{label}</label>}
      <input
        ref={ref}
        type={type}
        className={`input-field ${error ? 'border-red-400 focus:ring-red-400' : ''} ${className}`}
        {...props}
      />
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  ),
);
Input.displayName = 'Input';
