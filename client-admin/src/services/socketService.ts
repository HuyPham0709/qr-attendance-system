import { io, Socket } from 'socket.io-client'
import type { ScanOutcome } from '../utils/scanResults'

export interface CheckinUpdate {
  logId: string
  eventId: string
  result: ScanOutcome
  errorMessage?: string
  createdAt: string
  checkedInDelta: number
  attendeeId: string
  fullName: string
  status: string
  checkIn?: { checkInAt?: string; gate?: string }
  gate?: string
}

const socket: Socket = io(import.meta.env.VITE_API_URL || 'http://localhost:5000', {
  autoConnect: false,
  withCredentials: true,
})

export function joinEvent(eventId: string, onCheckin: (update: CheckinUpdate) => void, onConnection?: (connected: boolean) => void) {
  const handleConnect = () => {
    socket.emit('event:join', eventId, (result: { ok: boolean }) => onConnection?.(Boolean(result?.ok)))
  }
  const handleDisconnect = () => onConnection?.(false)
  socket.on('connect', handleConnect)
  socket.on('disconnect', handleDisconnect)
  socket.on('connect_error', handleDisconnect)
  socket.on('checkin:new', onCheckin)
  socket.connect()
  if (socket.connected) handleConnect()

  return () => {
    socket.emit('event:leave', eventId)
    socket.off('checkin:new', onCheckin)
    socket.off('connect', handleConnect)
    socket.off('disconnect', handleDisconnect)
    socket.off('connect_error', handleDisconnect)
    socket.disconnect()
  }
}
