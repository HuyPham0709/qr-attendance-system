import React from 'react'
import { Dialog } from 'radix-ui'
import { X } from '@phosphor-icons/react'

export function Modal({ open, onClose, title, children, width = 'max-w-lg' }: {
  open: boolean; onClose: () => void; title: string; children: React.ReactNode; width?: string
}) {
  return (
    <Dialog.Root open={open} onOpenChange={isOpen => { if (!isOpen) onClose() }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[#14211D]/60 backdrop-blur-xs transition-opacity" />
        <Dialog.Content
          className={`fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 bg-[#FFFDF7] border border-[#E2DDD0] rounded-xl shadow-2xl w-[92vw] ${width} max-h-[90vh] overflow-hidden flex flex-col`}
        >
          <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2DDD0] bg-[#F4F1E8]">
            <Dialog.Title className="text-base font-bold text-[#14211D] flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#FF5A36]" />
              {title}
            </Dialog.Title>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Đóng"
                className="p-1.5 rounded-lg text-[#8E9893] hover:text-[#14211D] hover:bg-[#ECE8DD] transition-colors cursor-pointer"
              >
                <X size={18} weight="bold" />
              </button>
            </Dialog.Close>
          </div>
          <div className="px-6 py-5 overflow-y-auto flex-1">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}