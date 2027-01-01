import { isAdminAuthenticated } from "@/lib/auth";
import LoginClient from "@/components/LoginClient";
import DashboardClient from "@/components/DashboardClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return <LoginClient />;
  }
  return <DashboardClient />;
}
