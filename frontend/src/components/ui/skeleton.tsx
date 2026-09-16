import React from 'react';

export interface SkeletonProps extends React.HTMLAttributes<HTMLElement> {
  as?: React.ElementType;
  variant?: 'default' | 'shimmer' | 'glass' | 'circle' | 'pill' | 'text';
  label?: string;
  animate?: boolean;
}

export function Skeleton({
  as: Component = 'div',
  variant = 'default',
  label = 'Loading content...',
  animate = true,
  className = '',
  children,
  ...props
}: SkeletonProps) {
  const getVariantClasses = () => {
    switch (variant) {
      case 'circle':
        return 'rounded-full aspect-square shrink-0';
      case 'pill':
        return 'rounded-full';
      case 'text':
        return 'rounded-md h-4 w-full';
      case 'glass':
        return 'skeleton-glass rounded-2xl';
      case 'shimmer':
        return 'skeleton-shimmer rounded-2xl';
      case 'default':
      default:
        return 'skeleton-shimmer rounded-xl';
    }
  };

  const animationClass = animate ? '' : 'before:hidden after:hidden animate-none';

  return (
    <Component
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={`relative select-none pointer-events-none ${getVariantClasses()} ${animationClass} ${className}`}
      {...props}
    >
      <span className="sr-only">{label}</span>
      {children}
    </Component>
  );
}

export default Skeleton;
