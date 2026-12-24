import { redirect } from "next/navigation";
import { getCurrentUser } from "./auth";
import { dashboardStats } from "./repo";
export async function requireUser() { const user = await getCurrentUser(); if (!user) redirect("/login"); return user; }
export async function requirePageUser() { const user = await requireUser(); const stats = await dashboardStats(user.id); return { user, stats }; }
