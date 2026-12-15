"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { toast } from "sonner";
import { PatientPicker, type PatientChoice } from "@/features/patients/components/patient-picker";
import { startViberConversationAction } from "@backend/features/messaging/messaging.controller";
import { messagingHref, type MessagingState } from "../messaging-state";
import { callAction, firstErrorMessage } from "@/lib/call-action";

const label = "flex flex-col gap-1.5 text-sm text-[#46566B]";
const MAX_BODY = 2000;

/** Starts a Viber chat with a patient: the first message goes out now and the conversation opens in the inbox. */
export function StartViberDialog({ state, connected }: { state: MessagingState; connected: boolean }) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [patient, setPatient] = useState<PatientChoice | null>(null);
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  const send = () => {
    if (!patient) return setError("Choose a patient first.");
    setError("");
    startTransition(async () => {
      const result = await callAction(() => startViberConversationAction({ patientId: patient.id, body }));
      if (!result.success) {
        setError(firstErrorMessage(result));
        return;
      }
      if (result.data.status === "failed") toast.error("Saved in the chat, but Viber didn't accept the message. Check the number and try again.");
      else toast.success(result.data.status === "sent" ? `Sent to ${patient.name} on Viber.` : "Message saved.");
      router.push(messagingHref(state, { start: false, c: result.data.conversationId, status: "open" }));
    });
  };

  return (
    <dialog
      ref={dialogRef}
      aria-label="Message on Viber"
      onClose={() => router.push(messagingHref(state, { start: false }))}
      className="m-auto w-[min(560px,calc(100vw-32px))] rounded-[28px] bg-[#F7F9FC] p-0 text-[#0E2A47] shadow-2xl backdrop:bg-[#0E2A47]/40"
    >
      <div className="flex max-h-[85vh] flex-col gap-4 overflow-y-auto p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xl">Message on Viber</h2>
          <button type="button" onClick={() => dialogRef.current?.close()} aria-label="Close" className="grid size-9 place-items-center rounded-full hover:bg-white">
            <X className="size-4" aria-hidden />
          </button>
        </div>
        <p className="text-xs text-[#5E6B7E]">
          {connected
            ? "Sends from the clinic's Viber account to the patient's mobile number on file. Replies appear in this inbox."
            : "Viber isn't connected, so the message is saved here without being sent."}
        </p>
        <div className={label}>
          <label htmlFor="viber-patient">Patient</label>
          <PatientPicker value={patient} onChange={setPatient} inputId="viber-patient" shape="rounded" />
        </div>
        <label className={label}>
          Message
          <textarea value={body} placeholder="Write your message" onChange={(e) => setBody(e.target.value)} rows={5} maxLength={MAX_BODY} className="rounded-2xl border border-[#D5DCE5] bg-white px-4 py-3 text-[15px]" />
        </label>
        {error ? (
          <p role="alert" className="rounded-xl bg-[#FDECEA] px-3 py-2 text-sm text-[#A1301F]">
            {error}
          </p>
        ) : null}
        <button type="button" disabled={pending || !body.trim()} onClick={send} className="fill-orange h-12 rounded-full text-[15px] font-medium text-[#0E2A47] disabled:opacity-60">
          {pending ? "Sending…" : "Send on Viber"}
        </button>
      </div>
    </dialog>
  );
}
