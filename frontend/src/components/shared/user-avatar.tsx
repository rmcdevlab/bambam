"use client";

import { useState } from "react";
import { initials } from "@/lib/platform/roles";
import { cn } from "@/lib/utils";

/**
 * Owner 2026-12-11: a person's round avatar — the SSO picture when there is one, otherwise (none, or it fails to
 * load) the initials. Decorative: the name is always written next to it. The caller sets size, colours and type.
 */
export function UserAvatar({ name, pictureUrl, className }: { name: string; pictureUrl?: string | null; className?: string }) {
  return <Face key={pictureUrl ?? ""} name={name} pictureUrl={pictureUrl} className={className} />;
}

function Face({ name, pictureUrl, className }: { name: string; pictureUrl?: string | null; className?: string }) {
  const [failed, setFailed] = useState(false);
  const photo = !!pictureUrl && !failed;
  return (
    <span aria-hidden className={cn("relative grid shrink-0 place-items-center overflow-hidden rounded-full", photo && "bg-muted", className)}>
      {photo
        // An external SSO URL or an inline data URI at 40–72 px: next/image optimisation adds nothing here.
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={pictureUrl} alt="" referrerPolicy="no-referrer" decoding="async" className="size-full object-cover" onError={() => setFailed(true)} />
        : initials(name)}
    </span>
  );
}
