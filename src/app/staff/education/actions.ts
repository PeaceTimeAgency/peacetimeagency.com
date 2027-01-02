"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getStaffSession } from "@/lib/staff/auth";
import { canManageEducation } from "@/lib/education/permissions";
import { createEducationLesson } from "@/lib/education/db";
import { validateEducationLesson } from "@/lib/education/validation";

export async function createLessonAction(
  formData: FormData
): Promise<void> {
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
    redirect("/staff/education/new?error=validation");
  }

  let lessonId: string;

  try {
    const lesson = await createEducationLesson(data);
    lessonId = lesson.id;
  } catch {
    redirect("/staff/education/new?error=save");
  }

  revalidatePath("/staff/education");

  redirect(
    `/staff/education?created=${encodeURIComponent(lessonId)}`
  );
}
