import React from 'react';

type BadgeVariant = 'preview' | 'not-implemented' | 'core' | 'neutral' | 'success' | 'warning' | 'error';

interface StatusBadgeProps {
  variant: BadgeVariant;
  children: React.ReactNode;
  className?: string;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  preview: 'bg-[#3182F6]/10 text-[#3182F6] border-[#3182F6]/20',
  'not-implemented': 'bg-[#F5F6F8] text-[#8B95A1] border-[#E5E8EB]',
  core: 'bg-[#00B894]/10 text-[#008F72] border-[#00B894]/25',
  neutral: 'bg-[#F5F6F8] text-[#4E5968] border-[#E5E8EB]',
  success: 'bg-[#00B894]/12 text-[#008F72] border-[#00B894]/25',
  warning: 'bg-[#F5A623]/14 text-[#B7791F] border-[#F5A623]/30',
  error: 'bg-[#E5484D]/12 text-[#C92A2A] border-[#E5484D]/25',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  variant,
  children,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  );
};
