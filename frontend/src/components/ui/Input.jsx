import { forwardRef } from 'react';

export const Input = forwardRef(({ className = '', label, type = 'text', ...props }, ref) => (
  <div className="mb-4">
    {label && <label className="label-text">{label}</label>}
    <input
      ref={ref}
      type={type}
      className={`input-field ${className}`}
      {...props}
    />
  </div>
));
Input.displayName = 'Input';