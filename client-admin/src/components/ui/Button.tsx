import React from 'react'

export function Button({
  children, variant = 'primary', size = 'md', onClick, disabled, className = '', type = 'button',
}: {
  children: React.ReactNode
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  onClick?: () => void
  disabled?: boolean
  className?: string
  type?: 'button' | 'submit'
}) {
  const v = {
    primary:   'bg-[#FF5A36] hover:bg-[#E84824] text-white shadow-xs border border-[#E84824]/20 active:scale-[0.98]',
    secondary: 'bg-[#FFFDF7] hover:bg-[#ECE8DD] text-[#14211D] border border-[#E2DDD0] shadow-xs active:scale-[0.98]',
    ghost:     'bg-transparent hover:bg-[#ECE8DD] text-[#48534E] hover:text-[#14211D]',
    danger:    'bg-[#C63D3D] hover:bg-[#B03232] text-white shadow-xs active:scale-[0.98]',
  }[variant]
  const s = {
    sm: 'px-3 py-1.5 text-xs rounded-md',
    md: 'px-4 py-2 text-sm rounded-lg',
    lg: 'px-6 py-2.5 text-base rounded-lg'
  }[size]
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 font-medium transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 ${v} ${s} ${className}`}
    >
      {children}
    </button>
  )
}