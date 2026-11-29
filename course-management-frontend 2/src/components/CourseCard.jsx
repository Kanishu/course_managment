import { useContext } from "react";
import { UserContextContainer } from "../context/userContextValue";
import { Link } from "react-router-dom";
import { CourseContextContainer } from "../context/courseContextValue";

const CourseCard = ({ course }) => {
  let {user} = useContext(UserContextContainer)
  let {deleteCourse} = useContext(CourseContextContainer)
  const {
    id,
    c_title,
    c_trainer,
    c_duration,
    c_img,
    c_price,
    c_description,
    c_category,
    c_level,
    c_rating,
  } = course;

  return (
    <div className="w-75 group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-indigo-200 hover:shadow-xl">
      <div className="relative h-52 overflow-hidden bg-slate-100">
        <img
          src={c_img}
          alt={c_title}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />

        <span className="absolute left-4 top-4 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-indigo-700 shadow-sm">
          {c_category || "Online Course"}
        </span>

        {c_level && (
          <span className="absolute right-4 top-4 rounded-full bg-slate-900/75 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
            {c_level}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <span className="text-sm text-slate-500">
            Course #{id}
          </span>

          {c_rating != null && (
            <span className="flex items-center gap-1 text-sm font-semibold text-amber-500">
              <span aria-hidden="true">★</span>
              {c_rating}
            </span>
          )}
        </div>

        <h2 className="mb-2 line-clamp-2 text-xl font-bold leading-snug text-slate-900 transition-colors group-hover:text-indigo-600">
          {c_title}
        </h2>

        <p className="mb-5 line-clamp-3 text-sm leading-6 text-slate-600">
          {c_description}
        </p>

        <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-3 text-sm text-slate-500">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-50 font-bold text-indigo-600">
              {c_trainer?.charAt(0) || "T"}
            </span>
            <span className="max-w-32 truncate font-medium text-slate-700">
              {c_trainer}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" />
              <path
                strokeLinecap="round"
                d="M12 7v5l3 2"
              />
            </svg>
            {c_duration}
          </div>
        </div>

        <div className="mt-auto flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <div>
            <p className="text-xs text-slate-500">Course price</p>
            <p className="text-2xl font-extrabold text-slate-900">
              {Number(c_price) === 0
                ? "Free"
                : `₹${Number(c_price).toLocaleString("en-IN")}`}
            </p>
          </div>

        {user?.role == 'admin' ? <div>
          <button onClick={()=>deleteCourse(id)}>Delete</button>
          <Link to={`course/${id}`}>Update</Link>

          </div>:  <Link to={`/coursedetails/${id}`}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-200"
          >
            View Course
            <span aria-hidden="true">↗</span>
          </Link>}
        </div>
      </div>
    </div>
  );
};

export default CourseCard;