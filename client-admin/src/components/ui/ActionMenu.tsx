import React from 'react'
import { DropdownMenu } from 'radix-ui'
import { DotsThree } from '@phosphor-icons/react'

export interface ActionMenuItem {
  label: string
  onSelect: () => void
  danger?: boolean
  disabled?: boolean
}

/** Menu "⋯" gom các thao tác phụ để hàng nút gọn hơn. */
export function ActionMenu({ items, disabled }: { items: ActionMenuItem[]; disabled?: boolean }) {
  if (!items.length) return null
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label="Thao tác khác"
          disabled={disabled}
          className="inline-flex items-center justify-center h-8 w-8 rounded-md border border-[#E2DDD0] bg-[#FFFDF7] text-[#14211D] hover:bg-[#ECE8DD] shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <DotsThree size={20} weight="bold" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-50 min-w-44 rounded-lg border border-[#E2DDD0] bg-[#FFFDF7] p-1 shadow-xl"
        >
          {items.map(item => (
            <DropdownMenu.Item
              key={item.label}
              disabled={item.disabled}
              onSelect={item.onSelect}
              className={`flex cursor-pointer select-none items-center rounded-md px-3 py-2 text-sm outline-none data-[disabled]:opacity-50 data-[disabled]:cursor-not-allowed ${
                item.danger
                  ? 'text-[#C63D3D] data-[highlighted]:bg-[#C63D3D]/10'
                  : 'text-[#14211D] data-[highlighted]:bg-[#ECE8DD]'
              }`}
            >
              {item.label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
