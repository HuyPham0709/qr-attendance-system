import { useState, useCallback } from "react";
import type { Attendee, ScanResponse } from "../models/types";
import { searchAttendees, recordManualCheckIn } from "../models/api";

export interface ManualCheckInState {
  isOpen: boolean;
  searchQuery: string;
  searchResults: Attendee[];
  selectedAttendee: Attendee | null;
  reason: string;
  isSearching: boolean;
  isSubmitting: boolean;
}

export interface ManualCheckInActions {
  openModal: () => void;
  closeModal: () => void;
  setSearchQuery: (q: string) => void;
  selectAttendee: (a: Attendee) => void;
  clearAttendeeSelection: () => void;
  setReason: (r: string) => void;
  submitManualCheckIn: (gate: string, eventId: string) => Promise<ScanResponse | null>;
}

export function useManualCheckIn() {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQueryState] = useState("");
  const [searchResults, setSearchResults] = useState<Attendee[]>([]);
  const [selectedAttendee, setSelectedAttendee] = useState<Attendee | null>(null);
  const [reason, setReasonState] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const openModal = useCallback(() => setIsOpen(true), []);

  const closeModal = useCallback(() => {
    setIsOpen(false);
    setSearchQueryState("");
    setSearchResults([]);
    setSelectedAttendee(null);
    setReasonState("");
  }, []);

  const setSearchQuery = useCallback(async (q: string) => {
    setSearchQueryState(q);
    setSelectedAttendee(null);
    if (q.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    setIsSearching(true);
    const results = await searchAttendees(q);
    setSearchResults(results);
    setIsSearching(false);
  }, []);

  const selectAttendee = useCallback((a: Attendee) => {
    setSelectedAttendee(a);
  }, []);

  const clearAttendeeSelection = useCallback(() => {
    setSelectedAttendee(null);
    setReasonState("");
  }, []);

  const setReason = useCallback((r: string) => setReasonState(r), []);

  const submitManualCheckIn = useCallback(
    async (gate: string, eventId: string): Promise<ScanResponse | null> => {
      if (!selectedAttendee || !reason.trim()) return null;
      setIsSubmitting(true);
      const response = await recordManualCheckIn(selectedAttendee.id, reason, gate, eventId);
      setIsSubmitting(false);
      closeModal();
      return response;
    },
    [selectedAttendee, reason, closeModal]
  );

  return {
    state: {
      isOpen,
      searchQuery,
      searchResults,
      selectedAttendee,
      reason,
      isSearching,
      isSubmitting,
    } as ManualCheckInState,
    actions: {
      openModal,
      closeModal,
      setSearchQuery,
      selectAttendee,
      clearAttendeeSelection,
      setReason,
      submitManualCheckIn,
    } as ManualCheckInActions,
  };
}
