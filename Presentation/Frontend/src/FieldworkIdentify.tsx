import type {ButtonHTMLAttributes} from 'react';
import './fieldworkIdentify.css';

export function FieldworkIdentify({children, ...props}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className="fl-identify" {...props}>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" aria-hidden="true">
      <path d="M2 9V3h6m8 0h6v6M2 15v6h6m8 0h6v-6"/><circle cx="12" cy="12" r="3.5"/>
    </svg>
    {children}
  </button>;
}
