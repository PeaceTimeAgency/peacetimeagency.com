"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getStaffSession } from "@/lib/staff/auth";
import { canManageEducation } from "@/lib/education/permissions";
import {
  createEducationLesson,
  updateEducationLesson,
  setEducationLessonStatus,
} from "@/lib/education/db";
import { validateEducationLesson } from "@/lib/education/validation";

export async function createLessonAction(
  _previousState: { error: string | null },
  formData: FormData
): Promise<{ error: string | null }> {
  const staff = await getStaffSession();

  if (!staff) {
    redirect("/staff/login");
  }

  if (!canManageEducation(staff)) {
    redirect("/staff/dashboard");
  }

  const input = {
    title: formData.get("title"),
    description: formData.get("description"),
    category: formData.get("category"),
    content: formData.get("content"),
    youtubeVideoId: formData.get("youtubeUrl"),
    discordUrl: formData.get("discordUrl"),
    metrics: formData.getAll("metrics"),
    featured: formData.get("featured") === "on",
  };

  let data;

  try {
    data = validateEducationLesson(input);
  } catch {
    return { error: "Please check your lesson fields and resource links." };
  }

  let lessonId: string;

  try {
    const lesson = await createEducationLesson(data);
    lessonId = lesson.id;
  } catch {
    return { error: "Unable to save your lesson. Please try again." };
  }

  revalidatePath("/staff/education");

  redirect(
    `/staff/education/${encodeURIComponent(lessonId)}?saved=1`
  );
}

async function requireEducationAccess() {
  const staff = await getStaffSession();

  if (!staff) {
    redirect("/staff/login");
  }

  if (!canManageEducation(staff)) {
    redirect("/staff/dashboard");
  }
}

function validLessonId(id: unknown): id is string {
  return typeof id === "string" &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id);
}

function refreshEducationPages(id: string) {
  revalidatePath("/staff/education");
  revalidatePath(`/staff/education/${id}`);
  revalidatePath("/creator/education");
  revalidatePath(`/creator/education/${id}`);
  revalidatePath("/creator/dashboard");
}

export async function updateLessonAction(
  _previousState: { error: string | null },
  formData: FormData
): Promise<{ error: string | null }> {
  await requireEducationAccess();

  const id = formData.get("id");
  const revision = Number(formData.get("revision"));

  if (!validLessonId(id)) {
    redirect("/staff/education");
  }

  const input = {
    title: formData.get("title"),
    description: formData.get("description"),
    category: formData.get("category"),
    content: formData.get("content"),
    youtubeVideoId: formData.get("youtubeUrl"),
    discordUrl: formData.get("discordUrl"),
    metrics: formData.getAll("metrics"),
    featured: formData.get("featured") === "on",
  };

  const editPath = `/staff/education/${id}`;

  if (!Number.isSafeInteger(revision) || revision < 1) {
    return { error: "Invalid lesson revision. Copy your changes before reloading." };
  }

  let data;

  try {
    data = validateEducationLesson(input);
  } catch {
    return { error: "Please check your lesson fields and resource links." };
  }

  try {
    await updateEducationLesson(id, revision, data);
  } catch {
    return { error: "Unable to save changes. The lesson may have a newer revision. Copy your changes before reloading." };
  }

  refreshEducationPages(id);

  redirect(`${editPath}?saved=1`);
}

export async function changeLessonStatusAction(
  formData: FormData
): Promise<void> {
  await requireEducationAccess();

  const id = formData.get("id");
  const revision = Number(formData.get("revision"));
  const status = formData.get("status");

  if (!validLessonId(id)) {
    redirect("/staff/education");
  }

  const editPath = `/staff/education/${id}`;

  if (
    !Number.isSafeInteger(revision) ||
    revision < 1 ||
    (status !== "draft" && status !== "published")
  ) {
    redirect(`${editPath}?error=validation`);
  }

  try {
    await setEducationLessonStatus(id, revision, status);
  } catch {
    redirect(`${editPath}?error=status`);
  }

  refreshEducationPages(id);

  redirect(`${editPath}?statusChanged=1`);
}
