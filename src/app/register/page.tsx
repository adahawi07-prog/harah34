import { requirePageRole } from "@/lib/auth";
import { maskPhone } from "@/lib/phone";
import RegisterForm from "./RegisterForm";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const user = await requirePageRole("/register", "TEAM_MANAGER");
  return <RegisterForm managerName={user.name} managerPhoneMasked={maskPhone(user.phone)} />;
}
