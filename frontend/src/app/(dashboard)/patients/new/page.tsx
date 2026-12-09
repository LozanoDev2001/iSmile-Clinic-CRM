import { redirect } from "next/navigation";

// New patients are added in a dialog over the patient list.
export default function NewPatientPage() {
  redirect("/patients?new=1");
}
