import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
}

export const Card: React.FC<CardProps> = ({ children, className = '' }) => {
  return (
    <div
      className={`bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden ${className}`}
    >
      {children}
    </div>
  );
};
