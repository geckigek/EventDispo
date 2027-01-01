import { redirect } from "next/navigation";
import { SystemRole } from "@prisma/client";
import { getAppSession } from "@/lib/api-session";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getAppSession();
  if (!session.user) {
    redirect("/login");
  }
  if (session.user.role !== SystemRole.ADMIN) {
    redirect("/dashboard");
  }
  return <>{children}</>;
}
