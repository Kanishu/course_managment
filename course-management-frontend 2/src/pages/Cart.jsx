import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import api from '../api'

const Cart = () => {
  const [enrollments, setEnrollments] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [activityLogs, setActivityLogs] = useState([])
  const [enrollmentToCancel, setEnrollmentToCancel] = useState(null)
  const [cancellingCourseId, setCancellingCourseId] = useState(null)

  useEffect(() => {
    const loadEnrollments = async () => {
      try {
        const [enrollmentResponse, activityResponse] = await Promise.all([
          api.get('/enrollments'),
          api.get('/activity'),
        ])
        setEnrollments(enrollmentResponse.data)
        setActivityLogs(activityResponse.data)
      } catch (error) {
        const message = error.response?.data?.message || 'Unable to load your courses.'
        setLoadError(message)
        toast.error(message)
      } finally {
        setLoading(false)
      }
    }
    loadEnrollments()
  }, [reloadKey])

  const confirmCancellation = async () => {
    if (!enrollmentToCancel) return

    const courseId = enrollmentToCancel.courseId
    try {
      setCancellingCourseId(courseId)
      await api.delete(`/enrollments/${encodeURIComponent(courseId)}`)
      setEnrollments((current) => current.map((enrollment) =>
        enrollment.courseId === courseId
          ? { ...enrollment, status: 'cancelled', cancelledAt: new Date().toISOString() }
          : enrollment
      ))
      setEnrollmentToCancel(null)
      toast.success('Enrollment cancellation saved.')
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to cancel this enrollment.')
    } finally {
      setCancellingCourseId(null)
    }
  }

  return (
    <div className="min-h-[60vh] bg-slate-50 px-4 py-10 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <h1 className="mb-2 text-3xl font-bold text-slate-900">My Courses</h1>
        <p className="mb-8 text-slate-600">Your enrollments are saved to your account.</p>
        {loading ? (
          <p className="text-slate-600" aria-live="polite">Loading your courses...</p>
        ) : loadError ? (
          <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
            <p className="mb-4 text-red-700">{loadError}</p>
            <button
              type="button"
              onClick={() => {
                setLoadError(null)
                setLoading(true)
                setReloadKey((current) => current + 1)
              }}
              className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700"
            >
              Try again
            </button>
          </div>
        ) : enrollments.length === 0 ? (
          <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
            <p className="mb-4 text-slate-600">You haven’t enrolled in any courses yet.</p>
            <Link to="/" className="font-semibold text-indigo-600 hover:text-indigo-800">
              Browse courses
            </Link>
          </div>
        ) : (
          <>
            {enrollments.some((enrollment) => enrollment.status !== 'cancelled') ? (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {enrollments.filter((enrollment) => enrollment.status !== 'cancelled').map(({ courseId, courseSnapshot, enrolledAt, email }) => (
                  <article key={courseId} className="overflow-hidden rounded-2xl bg-white shadow-sm">
                <img
                  src={courseSnapshot.c_img}
                  alt={courseSnapshot.c_title}
                  className="h-48 w-full object-cover"
                />
                <div className="p-5">
                  <p className="mb-2 text-sm font-medium text-emerald-700">Enrolled</p>
                  <h2 className="mb-2 text-xl font-bold text-slate-900">{courseSnapshot.c_title}</h2>
                  <p className="mb-4 text-sm text-slate-600">
                    Instructor: {courseSnapshot.c_trainer} · {courseSnapshot.c_duration}
                  </p>
                  <p className="mb-3 text-sm text-slate-600">
                    Enrolled email: <span className="font-medium text-slate-800">{email || 'Email unavailable'}</span>
                  </p>
                  <p className="mb-4 text-xs text-slate-500">
                    Enrolled {new Date(enrolledAt).toLocaleDateString()}
                  </p>
                  <Link
                    to={`/coursedetails/${courseId}`}
                    className="font-semibold text-indigo-600 hover:text-indigo-800"
                  >
                    View course
                  </Link>
                  <button
                    type="button"
                    onClick={() => setEnrollmentToCancel({ courseId, title: courseSnapshot.c_title })}
                    disabled={cancellingCourseId === courseId}
                    className="ml-5 font-semibold text-red-600 hover:text-red-800 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Cancel enrollment
                  </button>
                </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="rounded-2xl bg-white p-6 text-slate-600">
                You have no active enrollments.
              </p>
            )}
            {enrollments.some((enrollment) => enrollment.status === 'cancelled') && (
              <section className="mt-10">
                <h2 className="mb-4 text-xl font-bold text-slate-800">Cancelled enrollments</h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {enrollments.filter((enrollment) => enrollment.status === 'cancelled').map(({ courseId, courseSnapshot, cancelledAt, email }) => (
                    <article key={courseId} className="rounded-2xl border border-slate-200 bg-white p-5">
                      <p className="mb-2 text-sm font-semibold text-slate-500">Cancelled</p>
                      <h3 className="font-bold text-slate-900">{courseSnapshot.c_title}</h3>
                      <p className="mt-2 text-sm text-slate-600">
                        Enrolled email: <span className="font-medium text-slate-800">{email || 'Email unavailable'}</span>
                      </p>
                      {cancelledAt && (
                        <p className="mt-2 text-xs text-slate-500">
                          Cancelled {new Date(cancelledAt).toLocaleDateString()}
                        </p>
                      )}
                      {activityLogs.length > 0 && (
                        <section className="mt-10">
                          <h2 className="mb-4 text-xl font-bold text-slate-800">Activity history</h2>
                          <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
                            <ul className="divide-y divide-slate-100">
                              {activityLogs.map((activity, index) => (
                                <li key={`${activity.action}-${activity.occurredAt}-${index}`} className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                                  <span className="font-medium text-slate-800">
                                    {activity.action.replaceAll('_', ' ')}
                                    {activity.courseTitle ? ` · ${activity.courseTitle}` : ''}
                                  </span>
                                  <span className="text-sm text-slate-500">
                                    {activity.email} · {new Date(activity.occurredAt).toLocaleString()}
                                    {activity.durationSeconds != null
                                      ? ` · ${Math.floor(activity.durationSeconds / 60)} min`
                                      : ''}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </section>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
      {enrollmentToCancel && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !cancellingCourseId) {
              setEnrollmentToCancel(null)
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-enrollment-title"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
          >
            <h2 id="cancel-enrollment-title" className="text-xl font-bold text-slate-900">
              Cancel enrollment?
            </h2>
            <p className="mt-3 text-slate-600">
              Are you sure you want to cancel your enrollment in {enrollmentToCancel.title}?
              Your enrollment will be marked as cancelled and kept in your enrollment history.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setEnrollmentToCancel(null)}
                disabled={Boolean(cancellingCourseId)}
                className="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Keep enrollment
              </button>
              <button
                type="button"
                onClick={confirmCancellation}
                disabled={Boolean(cancellingCourseId)}
                className="rounded-lg bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700 disabled:cursor-wait disabled:opacity-60"
              >
                {cancellingCourseId ? 'Cancelling...' : 'Confirm cancellation'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

export default Cart
