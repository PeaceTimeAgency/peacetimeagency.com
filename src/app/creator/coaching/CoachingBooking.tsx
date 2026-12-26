"use client";

import { useEffect, useRef, useState } from "react";
import type { CoachingManager } from "@/lib/coaching/directory";
import type { AvailableCoachingSlot, CoachingDuration } from "@/lib/coaching/types";
import { getCoachingManagersAction, getCoachingSlotsAction, bookCoachingAppointmentAction } from "./actions";
import ManagerSelector from "./ManagerSelector";
import AppointmentSelector from "./AppointmentSelector";
import BookingConfirmation from "./BookingConfirmation";

type BookingResult = Extract<Awaited<ReturnType<typeof bookCoachingAppointmentAction>>, { success: true }>["appointment"];
const DAY = 86400000;

export default function CoachingBooking() {
  const [managers, setManagers] = useState<CoachingManager[]>([]);
  const [manager, setManager] = useState<CoachingManager | null>(null);
  const [duration, setDuration] = useState<CoachingDuration | null>(null);
  const [slots, setSlots] = useState<AvailableCoachingSlot[]>([]);
  const [slot, setSlot] = useState<AvailableCoachingSlot | null>(null);
  const [loadingManagers, setLoadingManagers] = useState(true);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [booking, setBooking] = useState(false);
  const [directoryError, setDirectoryError] = useState("");
  const [slotError, setSlotError] = useState("");
  const [bookingError, setBookingError] = useState("");
  const [receipt, setReceipt] = useState<BookingResult | null>(null);
  const [receiptName, setReceiptName] = useState("");
  const [anchor, setAnchor] = useState(0);
  const [page, setPage] = useState(0);
  const [retry, setRetry] = useState(0);
  const [directoryRetry, setDirectoryRetry] = useState(0);
  const submitting = useRef(false);
  const [uncertain, setUncertain] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadingManagers(true);
    setDirectoryError("");
    getCoachingManagersAction().then(result => {
      if (!active) return;
      if (result.success) setManagers(result.managers);
      else setDirectoryError(result.error);
    }).catch(() => {
      if (active) setDirectoryError("Unable to load coaching managers.");
    }).finally(() => {
      if (active) setLoadingManagers(false);
    });
    return () => { active = false; };
  }, [directoryRetry]);

  const staffId = manager?.staffId;
  const windowDays = manager?.bookingWindowDays ?? 0;
  const rangeStart = anchor + page * 7 * DAY;
  const rangeEnd = Math.min(rangeStart + 7 * DAY, anchor + windowDays * DAY);

  useEffect(() => {
    let active = true;
    if (!staffId || !duration || !anchor || rangeEnd <= rangeStart) return;
    setLoadingSlots(true);
    setSlots([]);
    setSlot(null);
    setSlotError("");
    getCoachingSlotsAction({ staffId, durationMinutes: duration, startAt: new Date(rangeStart).toISOString(), endAt: new Date(rangeEnd).toISOString() }).then(result => {
      if (!active) return;
      if (result.success) setSlots(result.slots);
      else setSlotError(result.error);
    }).catch(() => {
      if (active) setSlotError("Unable to load appointment times.");
    }).finally(() => {
      if (active) setLoadingSlots(false);
    });
    return () => { active = false; };
  }, [staffId, duration, anchor, rangeStart, rangeEnd, retry]);

  function clearSelection() {
    setSlots([]);
    setSlot(null);
    setSlotError("");
    setBookingError("");
    setLoadingSlots(true);
  }

  function selectManager(next: CoachingManager) {
    if (submitting.current || uncertain || next.staffId === staffId) return;
    clearSelection();
    setManager(next);
    setDuration(next.allowedDurations.includes(30) ? 30 : next.allowedDurations[0] ?? null);
    setAnchor(Date.now());
    setPage(0);
  }

  function selectDuration(next: CoachingDuration) {
    if (submitting.current || uncertain || next === duration) return;
    clearSelection();
    setDuration(next);
    setPage(0);
  }

  function changePage(next: number) {
    if (submitting.current || uncertain || next < 0 || next * 7 >= windowDays) return;
    clearSelection();
    setPage(next);
  }

  async function confirm(topic: string) {
    if (submitting.current || uncertain || !manager || !slot || loadingSlots || slot.staffId !== manager.staffId || slot.durationMinutes !== duration || !slots.some(item => item.startAt === slot.startAt && item.staffId === slot.staffId && item.durationMinutes === slot.durationMinutes)) return;
    submitting.current = true;
    setBooking(true);
    setBookingError("");
    try {
      const result = await bookCoachingAppointmentAction({ staffId: manager.staffId, startAt: slot.startAt, durationMinutes: slot.durationMinutes, topic });
      if (result.success) {
        setReceiptName(manager.displayName);
        setReceipt(result.appointment);
      } else {
        setBookingError(result.error);
        setUncertain(true);
      }
    } catch {
      setBookingError("The booking result could not be verified. Contact your management team before submitting another reservation.");
      setUncertain(true);
    } finally {
      submitting.current = false;
      setBooking(false);
    }
  }

  if (receipt) return (
    <section role="status" className="space-y-3 rounded-xl border border-green-500/30 bg-green-500/10 p-5">
      <h3 className="text-xl font-bold text-green-300">Appointment Confirmed!</h3>
      <p className="text-sm text-white">Your coaching session with {receiptName} is scheduled.</p>
      <p className="text-sm text-gray-300">{new Date(receipt.startAt).toLocaleString(undefined, { dateStyle: "full", timeStyle: "short" })} · {receipt.durationMinutes} minutes</p>
      <p className="break-all text-xs text-gray-400">Confirmation ID: {receipt.id}</p>
      <p className="whitespace-pre-wrap break-words text-sm text-gray-300">{receipt.topic}</p>
      <button type="button" className="rounded-xl border border-white/10 px-4 py-2 text-sm" onClick={() => { setReceipt(null); setManager(null); setDuration(null); setSlot(null); setSlots([]); setLoadingSlots(false); setPage(0); setAnchor(0); setDirectoryRetry(value => value + 1); }}>Return to manager selection</button>
    </section>
  );

  if (loadingManagers) return <p role="status" className="py-6 text-sm text-gray-400">Loading coaching managers...</p>;
  if (directoryError) return <div role="alert" className="space-y-3 py-4 text-sm text-red-300"><p>{directoryError}</p><button type="button" className="rounded-lg border border-white/10 px-4 py-2 text-white" onClick={() => setDirectoryRetry(value => value + 1)}>Try again</button></div>;

  return (
    <div className="mt-6 space-y-6">
      <ManagerSelector managers={managers} selectedStaffId={staffId ?? null} selectedDuration={duration} onSelectManager={selectManager} onSelectDuration={selectDuration} disabled={booking || uncertain} />
      {manager && duration && (
        <section className="space-y-4 border-t border-white/10 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button type="button" disabled={page === 0 || loadingSlots || booking || uncertain} onClick={() => changePage(page - 1)} className="rounded-lg border border-white/10 px-3 py-2 text-xs disabled:opacity-40">Previous 7 days</button>
            <span className="text-xs text-gray-400">Days {page * 7 + 1}–{Math.min((page + 1) * 7, windowDays)} of {windowDays}</span>
            <button type="button" disabled={(page + 1) * 7 >= windowDays || loadingSlots || booking || uncertain} onClick={() => changePage(page + 1)} className="rounded-lg border border-white/10 px-3 py-2 text-xs disabled:opacity-40">Next 7 days</button>
          </div>
          {slotError ? <div role="alert" className="space-y-2 text-sm text-red-300"><p>{slotError}</p><button type="button" disabled={booking || uncertain} onClick={() => { clearSelection(); setRetry(value => value + 1); }} className="rounded-lg border border-white/10 px-3 py-2 text-white">Retry availability</button></div> : <AppointmentSelector slots={slots} selectedSlot={slot} onSelectSlot={next => { if (!submitting.current && !uncertain && !loadingSlots) { setSlot(next); setBookingError(""); } }} loading={loadingSlots} disabled={booking || uncertain} />}
        </section>
      )}
      {manager && slot && !loadingSlots && !uncertain && <BookingConfirmation key={`${manager.staffId}:${slot.startAt}:${slot.durationMinutes}`} manager={manager} slot={slot} onConfirm={confirm} booking={booking} error={bookingError} />}
      {uncertain && <div role="alert" className="space-y-2 rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-4 text-sm text-yellow-200"><p>{bookingError}</p><p>Booking is paused on this page. Please ask your management team to verify whether an appointment was created before trying again.</p></div>}
    </div>
  );
}
