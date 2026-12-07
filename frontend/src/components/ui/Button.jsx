import { forwardRef } from 'react';

export const Button = forwardRef(({ className = '', type = 'button', disabled, children, ...props }, ref) => (
  <button
    ref={ref}
    type={type}
    disabled={disabled}
    className={`btn-primary ${className}`}
    {...props}
  >
    {children}
  </button>
));
Button.displayName = 'Button';