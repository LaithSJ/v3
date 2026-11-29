"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import Icon from "@/components/ui/Icon";
import { useAuthLink } from "@/components/auth/AuthModalProvider";
import s from "./Direct.module.css";

/** "Sign in to see this": opens the sign-in dialog and reloads the page's personal part once signed in. */
export default function SignInCard({ title, body, label }: { title: string; body: string; label: string }) {
  const router = useRouter();
  const signIn = useAuthLink("login", { onSuccess: () => router.refresh() });
  return (
    <div className={s.empty}>
      <span className={s.emptyIc}><Icon name="user" className="i-lg" /></span>
      <b>{title}</b>
      <p>{body}</p>
      <Link {...signIn} className="btn btn-dark btn-sm">{label}</Link>
    </div>
  );
}
