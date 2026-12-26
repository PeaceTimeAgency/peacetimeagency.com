"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getStaffReschedulingSlotsAction, rescheduleStaffAppointmentAction } from "./rescheduling-actions";
import type { StaffAppointmentSummary } from "@/lib/coaching/staff-appointments";
import type { AvailableCoachingSlot } from "@/lib/coaching/types";

const DAY = 86400000;
const TIME_ZONE = "America/Chicago";
const formatter = new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, dateStyle: "medium", timeStyle: "short" });
const dayFormatter = new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, dateStyle: "full" });
const timeFormatter = new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, hour: "numeric", minute: "2-digit", timeZoneName: "short" });
const buttonStyle = "rounded-lg border border-white/15 px-3 py-2 text-sm text-white disabled:opacity-40";

export default function StaffRescheduling({ appointment }: { appointment: StaffAppointmentSummary }) {
  const router = useRouter();
  const [now, setNow] = useState(0);
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState(0);
  const [page, setPage] = useState(0);
  const [slots, setSlots] = useState<AvailableCoachingSlot[]>([]);
  const [day, setDay] = useState("");
  const [selected, setSelected] = useState<AvailableCoachingSlot | null>(null);
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef(0);
  const lock = useRef(false);

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  const start = anchor + page * 7 * DAY;
  const end = Math.min(start + 7 * DAY, anchor + 90 * DAY);

  useEffect(() => {
    if (!open || !anchor || success) return;
    const id = ++requestId.current;
    setLoading(true);
    setSlots([]);
    setSelected(null);
    setDay("");
    setError("");
    async function load() {
      try {
        const result = await getStaffReschedulingSlotsAction({ appointmentId: appointment.id, expectedVersion: appointment.version, startAt: new Date(start).toISOString(), endAt: new Date(end).toISOString() });
        if (requestId.current !== id) return;
        if (result.success) setSlots(result.slots);
        else setError(result.error);
      } catch {
        if (requestId.current === id) setError("Unable to load replacement times.");
      } finally {
        if (requestId.current === id) setLoading(false);
      }
    }
    void load();
    return () => { requestId.current += 1; };
  }, [open, anchor, start, end, success, appointment.id, appointment.version]);

  function changePage(next: number) {
    if (lock.current || uncertain || next < 0 || next > 12) return;
    requestId.current += 1;
    setSlots([]); setSelected(null); setDay(""); setLoading(true); setError(""); setPage(next);
  }

  async function confirm() {
    if (lock.current || uncertain || loading || !selected || !reason.trim() || reason.length > 500 || Date.parse(appointment.startAt) <= Date.now() || Date.parse(selected.startAt) <= Date.now() || !slots.some(s => s.startAt === selected.startAt && s.endAt === selected.endAt && s.staffId === selected.staffId)) return;
    lock.current = true; setSubmitting(true); setError("");
    try {
      const result = await rescheduleStaffAppointmentAction({ appointmentId: appointment.id, expectedVersion: appointment.version, startAt: selected.startAt, reason: reason.trim() });
      if (result.success) { setSuccess(true); setOpen(false); router.refresh(); }
      else { setError(result.error); setUncertain(true); }
    } catch {
      setError("Unable to confirm the request. Refresh the calendar before trying again."); setUncertain(true);
    } finally { lock.current = false; setSubmitting(false); }
  }

  if (success) return <p role="status" className="text-sm text-green-300">Appointment rescheduled successfully.</p>;
  if (appointment.status !== "scheduled" || appointment.rescheduledToId || !now || Date.parse(appointment.startAt) <= now) return null;
  if (!open) return <button type="button" className={buttonStyle} onClick={() => { setAnchor(Date.now()); setPage(0); setReason(""); setError(""); setLoading(true); setOpen(true); }}>Reschedule Appointment</button>;

  const groups = new Map<string, AvailableCoachingSlot[]>();
  for (const slot of slots) {
    const key = dayFormatter.format(new Date(slot.startAt));
    groups.set(key, [...(groups.get(key) ?? []), slot]);
  }
  const activeDay = groups.has(day) ? day : groups.keys().next().value;
  const busy = submitting || uncertain;

  return (
    <div className="space-y-4 rounded-xl border border-white/10 bg-black/20 p-4">
      <h3 className="font-semibold text-white">Reschedule Coaching Appointment</h3>
      <div className="space-y-1 text-sm text-gray-300">
        <p>Creator: @{appointment.creatorUsername}</p>
        <p>Manager: {appointment.managerName}</p>
        <p>Original: {formatter.format(new Date(appointment.startAt))} ({appointment.durationMinutes} minutes)</p>
        <p className="text-xs text-gray-400">Manager, topic and duration remain unchanged. All times are Central.</p>
      </div>
      <p className="text-sm text-gray-300">The original appointment remains reserved until the replacement is confirmed.</p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" className={buttonStyle} disabled={busy || page === 0} onClick={() => changePage(page - 1)}>Previous</button>
        <span className="text-xs text-gray-400">{formatter.format(new Date(start))} to {formatter.format(new Date(end))}</span>
        <button type="button" className={buttonStyle} disabled={busy || page >= 12} onClick={() => changePage(page + 1)}>Next</button>
      </div>
      {loading ? <p role="status" className="text-sm text-gray-400">Loading replacement times...</p> : slots.length === 0 ? <p className="text-sm text-gray-400">No replacement times in this range.</p> : (
        <>
          <p className="text-sm font-semibold text-white">Choose a replacement date</p>
          <div className="flex flex-wrap gap-2">
            {[...groups.keys()].map(key => <button key={key} type="button" aria-pressed={key === activeDay} disabled={busy} className={`${buttonStyle} ${key === activeDay ? "bg-primary/20" : ""}`} onClick={() => { setDay(key); setSelected(null); setError(""); }}>{key}</button>)}
          </div>
          <p className="text-sm font-semibold text-white">Choose a replacement time</p>
          <div className="flex flex-wrap gap-2">
            {(activeDay ? groups.get(activeDay) ?? [] : []).map(slot => <button key={slot.startAt} type="button" aria-pressed={selected?.startAt === slot.startAt} disabled={busy} className={`${buttonStyle} ${selected?.startAt === slot.startAt ? "bg-primary/20" : ""}`} onClick={() => { setSelected(slot); setError(""); }}>{timeFormatter.format(new Date(slot.startAt))}</button>)}
          </div>
        </>
      )}
      {selected && <div className="space-y-2">
        <p className="text-sm text-white">Replacement: {formatter.format(new Date(selected.startAt))} to {timeFormatter.format(new Date(selected.endAt))}</p>
        <label htmlFor={`staff-reschedule-${appointment.id}`} className="block text-sm text-gray-300">Reason for rescheduling</label>
        <textarea id={`staff-reschedule-${appointment.id}`} value={reason} onChange={e => setReason(e.target.value)} maxLength={500} rows={3} disabled={busy} className="w-full rounded-lg border border-white/10 bg-black/20 p-3 text-sm text-white" />
        <p className="text-xs text-gray-400">Visible to the creator. Do not include confidential staff notes. ({reason.length}/500)</p>
      </div>}
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {uncertain ? <button type="button" className={buttonStyle} onClick={() => window.location.reload()}>Refresh Calendar</button> : <button type="button" disabled={busy || loading || !selected || !reason.trim()} onClick={confirm} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">{submitting ? "Confirming..." : "Confirm Rescheduling"}</button>}
        <button type="button" disabled={busy} className={buttonStyle} onClick={() => { if (lock.current) return; requestId.current += 1; setOpen(false); setSlots([]); setSelected(null); setDay(""); setLoading(false); }}>Keep Original Appointment</button>
      </div>
    </div>
  );
}
