import type { ReactNode } from "react";
import { BookOpen, GraduationCap, Users } from "lucide-react";
import type { LandingStats as Stats } from "~/modules/landing-page/index.server";

export function LandingStats({ stats }: { stats: Stats }) {
  return (
    <section className="border-y border-border bg-muted/50">
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-6 py-12 sm:grid-cols-3">
        <Stat icon={<BookOpen className="size-5 text-primary" />}>
          <p className="text-2xl font-bold">{stats.courses}</p>
          <p className="text-sm text-muted-foreground">Available courses</p>
        </Stat>
        <Stat icon={<GraduationCap className="size-5 text-primary" />}>
          <p className="text-2xl font-bold">{stats.categories}</p>
          <p className="text-sm text-muted-foreground">Categories</p>
        </Stat>
        <Stat icon={<Users className="size-5 text-primary" />}>
          <p className="text-2xl font-bold">Self-paced</p>
          <p className="text-sm text-muted-foreground">
            Learn on your schedule
          </p>
        </Stat>
      </div>
    </section>
  );
}

function Stat({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center gap-4">
      <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary/10">
        {icon}
      </div>
      <div>{children}</div>
    </div>
  );
}
