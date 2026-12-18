import { get, post, patch, del } from './api'

export interface TicketTypeItem {
  _id: string
  eventId: string
  name: string
  description?: string
  price: number
  quantityLimit?: number | null
  quantitySold: number
  isActive: boolean
}

export async function listTicketTypes(eventId: string) {
  return get<{ data: TicketTypeItem[]; pagination: { total: number } }>(`/api/ticket-types?eventId=${encodeURIComponent(eventId)}&limit=100`)
}

export async function createTicketType(data: { eventId: string; name: string; price: number; quantityLimit?: number | null; description?: string }) {
  return post<TicketTypeItem>('/api/ticket-types', data)
}

export async function updateTicketType(id: string, data: { name: string; price: number; quantityLimit: number; description?: string }) {
  return patch<TicketTypeItem>(`/api/ticket-types/${id}`, data)
}

export async function deleteTicketType(id: string) {
  return del<{ message: string }>(`/api/ticket-types/${id}`)
}
