import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
}

export const Card: React.FC<CardProps> = ({ children, className = '' }) => {
  return (
    <div
      className={`bg-surface border border-line rounded-xl overflow-hidden ${className}`}
    >
      {children}
    </div>
  );
};
