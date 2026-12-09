"use server";

import { revalidatePath } from "next/cache";
import { runAction, type ActionResult } from "@backend/lib/api/response";
import { requireAuth } from "@backend/lib/authorization";
import { createContact, listContacts, updateContact } from "./contacts.service";
import type { ContactInput, ContactList, NewContactInput } from "./contacts.types";

// Contact names and numbers also show on patient files, leads and the calendar.
const revalidate = () => revalidatePath("/", "layout");

export async function updateContactAction(id: string, input: ContactInput): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    await updateContact(await requireAuth(), id, input);
    revalidate();
    return { id };
  }, "Contact saved.");
}

export async function createContactAction(input: NewContactInput): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const created = await createContact(await requireAuth(), input);
    revalidate();
    return created;
  }, "Contact added.");
}

/** A further page of the contact directory, for loading more rows inside the list. */
export async function listContactsAction(query: { type?: string; search?: string; page: number }): Promise<ActionResult<ContactList>> {
  return runAction(async () => listContacts(await requireAuth(), query));
}
