import { useContext } from "react";
import CourseCard from "../components/CourseCard";
import { CourseContextContainer } from "../context/courseContextValue";

const Course = () => {
   let {allCourses, coursesLoading, coursesError, retryCourses} = useContext(CourseContextContainer)

  if (coursesLoading) {
    return (
      <main className="min-h-[60vh] bg-slate-50 px-4 py-10 text-center text-slate-600" aria-live="polite">
        Loading courses...
      </main>
    )
  }

  if (coursesError) {
    return (
      <main className="min-h-[60vh] bg-slate-50 px-4 py-10 text-center">
        <p className="mb-4 text-red-700">{coursesError}</p>
        <button
          type="button"
          onClick={retryCourses}
          className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700"
        >
          Try again
        </button>
      </main>
    )
  }

  if (!allCourses?.length) {
    return (
      <main className="min-h-[60vh] bg-slate-50 px-4 py-10 text-center text-slate-600">
        No courses are available yet.
      </main>
    )
  }

  return (
    <div className="flex flex-wrap gap-10 justify-center pt-10">
      {allCourses.map((course) => {
        return <CourseCard key={course.id} course={course} />;
      })}
    </div>
  );
};

export default Course;
