import { useEffect, useState } from 'react'
import toast from 'react-hot-toast';
import api from '../api';
import { CourseContextContainer } from './courseContextValue'

const CourseContext = ({children}) => {
  let [allCourses, setAllCourses] = useState(null);
  let [coursesLoading, setCoursesLoading] = useState(true);
  let [coursesError, setCoursesError] = useState(null);
  let [reloadKey, setReloadKey] = useState(0);

  let handleAddCourse = (data)=>{
    setAllCourses((current) => [...(current || []), data])
  }

  let handleUpdateCourse = (courseData)=>{
    setAllCourses((current) => (current || []).map((course)=>{
        return course.id === courseData.id ? courseData : course;
    })
    )
  }

  useEffect(()=>{
    let active = true
    api.get("/courses")
      .then((res) => {
        if (active) {
          setAllCourses(res.data)
          setCoursesError(null)
        }
      })
      .catch((error) => {
        if (active) {
          const message = error.response?.data?.message || "Unable to load courses."
          setCoursesError(message)
          toast.error(message)
        }
      })
      .finally(() => {
        if (active) setCoursesLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadKey])

  let retryCourses = () => {
    setCoursesError(null)
    setCoursesLoading(true)
    setReloadKey((current) => current + 1)
  }

  let deleteCourse = async(id)=>{
    try {
      let res = await api.delete(`/courses/${id}`)
      setAllCourses((current) => (current || []).filter((course) => course.id !== id))
      if(res.status === 200 && res.data){
        toast.success('Deleted successfully')
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Unable to delete course.")
    }

  }
  return (
    <CourseContextContainer.Provider value={{allCourses, coursesLoading, coursesError, retryCourses, handleAddCourse , deleteCourse , handleUpdateCourse}}>
        {children}
    </CourseContextContainer.Provider>
  )
}

export default CourseContext