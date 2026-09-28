import React from 'react'

export function Input({ label, placeholder, type = 'text', error, value, onChange, suffix }: {
  label?: string; placeholder?: string; type?: string; error?: string
  value?: string; onChange?: (v: string) => void; suffix?: React.ReactNode
}) {
  return (
    <div className="min-w-0">
      {label && <label className="block text-xs font-semibold uppercase tracking-wider text-[#48534E] mb-1.5">{label}</label>}
      <div className="relative">
        <input
          type={type}
          value={value}
          onChange={e => onChange?.(e.target.value)}
          placeholder={placeholder}
          className={`block w-full min-w-0 max-w-full px-3.5 py-2.5 text-sm rounded-lg border bg-[#FFFDF7] text-[#14211D] placeholder:text-[#8E9893] outline-none transition-all
            ${error ? 'border-[#C63D3D] ring-2 ring-[#FCEEEE]' : 'border-[#E2DDD0] focus:border-[#FF5A36] focus:ring-2 focus:ring-[#FF5A36]/10'}
            ${suffix ? 'pr-10' : ''}`}
        />
        {suffix && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8E9893]">{suffix}</span>}
      </div>
      {error && <p className="mt-1 text-xs text-[#C63D3D]">{error}</p>}
    </div>
  )
}
