import { useState, useCallback } from "react";
import type { Event, Gate } from "../models/types";
import { getEvents } from "../models/api";

export interface EventSelectionState {
  events: Event[];
  selectedEvent: Event | null;
  selectedGate: Gate | null;
  loading: boolean;
}

export interface EventSelectionActions {
  loadEvents: () => Promise<void>;
  selectEvent: (event: Event) => void;
  selectGate: (gate: Gate) => void;
  clearSelection: () => void;
  refreshEventStats: () => Promise<void>;
}

export function useEventSelection() {
  const [events, setEvents] = useState<Event[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);
  const [selectedGate, setSelectedGate] = useState<Gate | null>(null);
  const [loading, setLoading] = useState(false);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    const data = await getEvents();
    setEvents(data);
    setLoading(false);
  }, []);

  const selectEvent = useCallback((event: Event) => {
    setSelectedEvent(event);
    setSelectedGate(null);
    if (event.gates.length === 1) {
      setSelectedGate(event.gates[0]);
    }
  }, []);

  const selectGate = useCallback((gate: Gate) => {
    setSelectedGate(gate);
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedEvent(null);
    setSelectedGate(null);
  }, []);

  const refreshEventStats = useCallback(async () => {
    const data = await getEvents();
    setEvents(data);
    setSelectedEvent((prev) => {
      if (!prev) return null;
      return data.find((e: Event) => e.id === prev.id) ?? prev;
    });
  }, []);

  return {
    state: { events, selectedEvent, selectedGate, loading } as EventSelectionState,
    actions: { loadEvents, selectEvent, selectGate, clearSelection, refreshEventStats } as EventSelectionActions,
  };
}
