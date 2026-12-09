import { notFound, redirect } from "next/navigation";
import { patientIdSchema } from "@backend/features/patients/patient.schema";

// Editing happens in a dialog on the patient's file; this keeps old links working.
export default async function EditPatientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!patientIdSchema.safeParse(id).success) notFound();
  redirect(`/patients/${id}?edit=1`);
}
