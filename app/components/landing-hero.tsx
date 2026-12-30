import { Link } from "react-router";
import { ArrowRight, BookOpen, Sparkles, User } from "lucide-react";
import { Button } from "~/components/ui/button";
import { CourseImage } from "~/components/course-image";
import type {
  FeaturedCourse,
  LandingStats,
} from "~/modules/landing-page/index.server";

export function LandingHero({
  newestCourse,
  stats,
  signedIn,
}: {
  newestCourse: FeaturedCourse | undefined;
  stats: LandingStats;
  signedIn: boolean;
}) {
  return (
    <section className="relative overflow-hidden">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-20 lg:grid-cols-[1.15fr_1fr] lg:py-28">
        <div>
          {stats.courses > 0 && (
            <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-muted/60 px-3 py-1 text-xs font-medium text-muted-foreground">
              <Sparkles className="size-3.5 text-primary" />
              {stats.courses} {stats.courses === 1 ? "course" : "courses"} from{" "}
              {stats.instructors}{" "}
              {stats.instructors === 1 ? "instructor" : "instructors"}
            </p>
          )}
          <h1 className="text-5xl font-bold tracking-tight sm:text-6xl">
            Learn to code,
            <br />
            <span className="text-muted-foreground">at your own pace</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">
            Structured courses built by experienced instructors. Track your
            progress, take quizzes, and build real-world skills.
          </p>
          <HeroActions signedIn={signedIn} students={stats.students} />
        </div>
        {newestCourse && <NewestCoursePreview course={newestCourse} />}
      </div>
    </section>
  );
}

function HeroActions({
  signedIn,
  students,
}: {
  signedIn: boolean;
  students: number;
}) {
  return (
    <>
      <div className="mt-10 flex flex-wrap items-center gap-4">
        <Button asChild size="lg">
          <Link to="/courses">
            Browse Courses
            <ArrowRight className="ml-2 size-4" />
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          {signedIn ? (
            <Link to="/dashboard">Go to your dashboard</Link>
          ) : (
            <Link to="/signup">Create a free account</Link>
          )}
        </Button>
      </div>
      {students > 0 && (
        <p className="mt-8 text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">
            {students} {students === 1 ? "student" : "students"}
          </span>{" "}
          {students === 1 ? "is" : "are"} already enrolled.
        </p>
      )}
    </>
  );
}

function NewestCoursePreview({ course }: { course: FeaturedCourse }) {
  return (
    <div className="relative isolate">
      <div
        aria-hidden
        className="absolute -inset-4 -z-10 rotate-3 rounded-2xl bg-primary/5"
      />
      <Link
        to={`/courses/${course.slug}`}
        className="group block overflow-hidden rounded-xl border border-border bg-card shadow-lg transition-shadow hover:shadow-xl"
      >
        <CourseImage
          src={course.coverImageUrl}
          alt={course.title}
          className="aspect-video w-full object-cover"
        />
        <div className="p-6">
          <p className="text-xs font-medium uppercase tracking-wide text-primary">
            Newest course · {course.categoryName}
          </p>
          <h2 className="mt-2 text-xl font-semibold group-hover:text-primary">
            {course.title}
          </h2>
          <div className="mt-4 flex items-center gap-4 text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <User className="size-4" />
              {course.instructorName}
            </span>
            <span className="flex items-center gap-1.5">
              <BookOpen className="size-4" />
              {course.lessonCount} lessons
            </span>
          </div>
        </div>
      </Link>
    </div>
  );
}
