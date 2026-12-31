import Link from "next/link";

import { LogoutButton } from "@/components/auth/LogoutButton";

export function Topbar({
  userEmail,
  displayName: name,
  greeting = "Welcome back"
}: {
  userEmail: string;
  displayName?: string | null;
  greeting?: string;
}) {
  const displayName = name && name.trim() ? name.trim() : userEmail.split("@")[0];
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <header className="topbar">
      <div>
        <h1>
          {greeting}, {displayName}
        </h1>
        <p>Your training and progress in one place.</p>
      </div>

      <div className="topbar-user">
        <Link href="/settings" className="avatar" aria-label="Settings">
          {initial}
        </Link>
        <LogoutButton />
      </div>
    </header>
  );
}
