import { Link } from "react-router";
import { BookOpen, User } from "lucide-react";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from "~/components/ui/card";
import { CourseImage } from "~/components/course-image";
import type { FeaturedCourse } from "~/modules/landing-page/index.server";

export function LandingCourseCard({ course }: { course: FeaturedCourse }) {
  return (
    <Link to={`/courses/${course.slug}`} className="group">
      <Card className="h-full overflow-hidden pt-0 transition-shadow group-hover:shadow-md">
        <CourseImage
          src={course.coverImageUrl}
          alt={course.title}
          className="aspect-video w-full object-cover"
        />
        <CardHeader>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {course.categoryName}
          </p>
          <h3 className="font-semibold leading-snug group-hover:text-primary">
            {course.title}
          </h3>
        </CardHeader>
        <CardContent>
          <p className="line-clamp-2 text-sm text-muted-foreground">
            {course.description}
          </p>
        </CardContent>
        <CardFooter className="flex items-center justify-between text-xs text-muted-foreground">
          <CourseMeta course={course} size="small" />
        </CardFooter>
      </Card>
    </Link>
  );
}

const META_SIZES = {
  small: { item: "gap-1", icon: "size-3" },
  large: { item: "gap-1.5", icon: "size-4" },
};

/** The instructor and lesson count, the facts every landing course shows. */
export function CourseMeta({
  course,
  size,
}: {
  course: FeaturedCourse;
  size: keyof typeof META_SIZES;
}) {
  const { item, icon } = META_SIZES[size];
  return (
    <>
      <span className={`flex items-center ${item}`}>
        <User className={icon} />
        {course.instructorName}
      </span>
      <span className={`flex items-center ${item}`}>
        <BookOpen className={icon} />
        {course.lessonCount} {course.lessonCount === 1 ? "lesson" : "lessons"}
      </span>
    </>
  );
}
