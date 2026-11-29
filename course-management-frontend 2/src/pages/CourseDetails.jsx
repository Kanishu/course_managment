import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import api from '../api'

const CourseDetails = () => {
    let navigate = useNavigate()
    let [course , setCourseData] = useState(null)
    let [courseLoading, setCourseLoading] = useState(true)
    let [courseError, setCourseError] = useState(null)
    let [enrolling, setEnrolling] = useState(false)
    let [isEnrolled, setIsEnrolled] = useState(false)
    let [courseSession, setCourseSession] = useState(null)
    let [activityLogs, setActivityLogs] = useState([])
    let {id} = useParams()
    useEffect(()=>{
      let active = true
      api.get(`/courses/${id}`)
        .then((res) => {
          if (active) setCourseData(res.data)
        })
        .catch((error) => {
          if (active) {
            const message = error.response?.data?.message || 'Unable to load this course.'
            setCourseError(message)
            toast.error(message)
          }
        })
        .finally(() => {
          if (active) setCourseLoading(false)
        })
      return () => {
        active = false
      }
    }, [id])

    useEffect(() => {
      let active = true
      Promise.all([
        api.get('/enrollments'),
        api.get('/activity', { params: { courseId: id } }),
      ])
        .then(([enrollmentResponse, activityResponse]) => {
          if (!active) return
          const enrollment = enrollmentResponse.data.find((item) => item.courseId === id)
          setActivityLogs(activityResponse.data)
          setIsEnrolled(enrollment?.status === 'enrolled')
        })
        .catch((error) => {
          if (active) {
            toast.error(error.response?.data?.message || 'Unable to load your course activity.')
          }
        })
      return () => {
        active = false
      }
    }, [id])

    useEffect(() => {
      if (!course || course.id !== id || !isEnrolled) return undefined

      let disposed = false
      let sessionId = null
      let heartbeatId = null

      const sendExitBeacon = (activeSessionId) => {
        const token = localStorage.getItem('token')
        if (!token) return

        const body = new Blob([JSON.stringify({ token })], { type: 'text/plain' })
        const url = `${api.defaults.baseURL}/course-sessions/${encodeURIComponent(activeSessionId)}/exit-beacon`
        const beaconQueued = navigator.sendBeacon?.(url, body) ?? false
        if (!beaconQueued) {
          fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({ token }),
            keepalive: true,
          }).catch((error) => console.error('Unable to record course session exit:', error))
        }
      }

      api.post(`/courses/${encodeURIComponent(id)}/sessions`)
        .then((response) => {
          sessionId = response.data.id
          if (disposed) {
            sendExitBeacon(sessionId)
            return
          }

          setCourseSession(response.data)
          setActivityLogs((current) => [{
            action: 'course_enter',
            courseId: response.data.courseId,
            courseTitle: response.data.courseTitle,
            courseSessionId: response.data.id,
            email: response.data.email,
            occurredAt: response.data.startedAt,
          }, ...current])
          let heartbeatFailureReported = false
          heartbeatId = window.setInterval(() => {
            api.patch(`/course-sessions/${encodeURIComponent(sessionId)}/heartbeat`).catch((error) => {
              if (!heartbeatFailureReported) {
                heartbeatFailureReported = true
                toast.error(error.response?.data?.message || 'Course activity heartbeat failed.')
              }
            })
          }, 30_000)
        })
        .catch((error) => {
          if (!disposed) {
            toast.error(error.response?.data?.message || 'Unable to start a course session.')
          }
        })

      return () => {
        disposed = true
        if (heartbeatId) window.clearInterval(heartbeatId)
        if (sessionId) sendExitBeacon(sessionId)
      }
    }, [course, id, isEnrolled])

    const handleEnroll = async () => {
      try {
        setEnrolling(true)
        const res = await api.post('/enrollments', { courseId: course.id })
        toast.success(res.status === 201 ? 'Enrollment saved!' : 'You are already enrolled.')
        navigate('/cart')
      } catch (error) {
        toast.error(error.response?.data?.message || 'Unable to enroll in this course.')
      } finally {
        setEnrolling(false)
      }
    }

    const handleExitCourse = async () => {
      if (!courseSession) return
      try {
        const response = await api.post(`/course-sessions/${encodeURIComponent(courseSession.id)}/exit`)
        setCourseSession(null)
        setActivityLogs((current) => [{
          action: 'course_exit',
          courseId: response.data.courseId,
          courseTitle: response.data.courseTitle,
          courseSessionId: response.data.id,
          email: response.data.email,
          occurredAt: response.data.endedAt,
        }, ...current])
        toast.success('Course exit recorded.')
        navigate('/cart')
      } catch (error) {
        toast.error(error.response?.data?.message || 'Unable to record course exit.')
      }
    }

    if (courseLoading) {
      return <main className="min-h-[60vh] bg-gray-100 px-4 py-10 text-center text-gray-600" aria-live="polite">Loading course...</main>
    }

    if (courseError || !course) {
      return <main className="min-h-[60vh] bg-gray-100 px-4 py-10 text-center text-red-700">{courseError || 'Course not found.'}</main>
    }

    return (
      <div className="min-h-screen bg-gray-100 px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl overflow-hidden rounded-2xl bg-white shadow-xl">
        {/* Course Image */}
        <div className="relative">
          <img
            src={course.c_img}
            alt={course.c_title}
            className="h-64 w-full object-cover sm:h-80"
          />

          <span className="absolute left-5 top-5 rounded-full bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">
            {course.c_category}
          </span>
          <button onClick={()=>navigate(-1)} className="absolute left-5 top-5 rounded-full bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">
            Back
          </button>

          <span className="absolute right-5 top-5 rounded-full bg-green-100 px-4 py-2 text-sm font-semibold text-green-700">
            {course.c_status}
          </span>
        </div>

        {/* Course Content */}
        <div className="grid gap-10 p-6 sm:p-10 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-indigo-600">
              Course ID: {course.id}
            </p>

            <h1 className="mb-4 text-3xl font-bold text-gray-900 sm:text-4xl">
              {course.c_title}
            </h1>

            <p className="mb-6 leading-7 text-gray-600">
              {course.c_description}
            </p>

            {/* Trainer */}
            <div className="mb-8 flex items-center gap-4 rounded-xl bg-gray-50 p-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-indigo-100 text-xl font-bold text-indigo-600">
                {course.c_trainer.charAt(0)}
              </div>

              <div>
                <p className="text-sm text-gray-500">Course Instructor</p>
                <h3 className="text-lg font-semibold text-gray-900">
                  {course.c_trainer}
                </h3>
              </div>
            </div>

            {/* Course Information */}
            <h2 className="mb-4 text-xl font-bold text-gray-900">
              Course Information
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-gray-200 p-5">
                <p className="text-sm text-gray-500">Duration</p>
                <p className="mt-2 font-semibold text-gray-900">
                  {course.c_duration}
                </p>
              </div>

              <div className="rounded-xl border border-gray-200 p-5">
                <p className="text-sm text-gray-500">Difficulty Level</p>
                <p className="mt-2 font-semibold text-gray-900">
                  {course.c_level}
                </p>
              </div>

              <div className="rounded-xl border border-gray-200 p-5">
                <p className="text-sm text-gray-500">Language</p>
                <p className="mt-2 font-semibold text-gray-900">
                  {course.c_language}
                </p>
              </div>

              <div className="rounded-xl border border-gray-200 p-5">
                <p className="text-sm text-gray-500">Certificate</p>
                <p className="mt-2 font-semibold text-gray-900">
                  {course.c_certificate ? "Included" : "Not Included"}
                </p>
              </div>
            </div>
          </div>

          {/* Enrollment Card */}
          <div>
            <div className="rounded-2xl border border-gray-200 p-6 shadow-sm">
              <p className="mb-2 text-sm font-medium text-gray-500">
                Course Price
              </p>

              <div className="mb-5 flex items-baseline gap-2">
                <span className="text-4xl font-bold text-gray-900">
                  ₹{course.c_price}
                </span>
              </div>

              <div className="mb-5 flex items-center justify-between border-b border-gray-100 pb-4">
                <span className="text-gray-600">Rating</span>
                <span className="font-semibold text-gray-900">
                  <span className="text-yellow-500">★</span>{" "}
                  {course.c_rating} / 5
                </span>
              </div>

              <div className="mb-6 flex items-center justify-between border-b border-gray-100 pb-4">
                <span className="text-gray-600">Students</span>
                <span className="font-semibold text-gray-900">
                  {course.c_students.toLocaleString("en-IN")}
                </span>
              </div>

              <button
                type="button"
                onClick={handleEnroll}
                disabled={enrolling}
                className="block w-full rounded-xl bg-indigo-600 px-6 py-3.5 text-center font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-200 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {enrolling ? 'Enrolling...' : 'Enroll Now'}
              </button>
              {courseSession && (
                <button
                  type="button"
                  onClick={handleExitCourse}
                  className="mt-3 block w-full rounded-xl border border-indigo-600 px-6 py-3.5 text-center font-semibold text-indigo-700 transition hover:bg-indigo-50"
                >
                  Exit course and save session
                </button>
              )}
              {isEnrolled && !courseSession && (
                <p className="mt-3 text-center text-xs text-emerald-700" aria-live="polite">
                  Your course session will be recorded automatically.
                </p>
              )}
              {activityLogs.length > 0 && (
                <section className="mt-5 border-t border-gray-100 pt-4">
                  <h2 className="mb-2 text-sm font-semibold text-gray-700">Recent activity</h2>
                  <ul className="space-y-2 text-xs text-gray-500">
                    {activityLogs.slice(0, 5).map((activity, index) => (
                      <li key={`${activity.action}-${activity.occurredAt}-${index}`}>
                        {activity.action.replaceAll('_', ' ')} ·{' '}
                        {new Date(activity.occurredAt).toLocaleString()}
                        {activity.durationSeconds != null
                          ? ` · ${Math.floor(activity.durationSeconds / 60)} min`
                          : ''}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <p className="mt-4 text-center text-xs text-gray-500">
                Enrollment is recorded to your account. No payment is processed.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default CourseDetails