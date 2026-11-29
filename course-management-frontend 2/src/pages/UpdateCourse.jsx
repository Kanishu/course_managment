import { useContext, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { CourseContextContainer } from '../context/courseContextValue';
import toast from 'react-hot-toast';
import api from '../api'

const UpdateCourse = () => {
    let {id} = useParams();
    let navigate = useNavigate()
    let {handleUpdateCourse} = useContext(CourseContextContainer)
        let [courseData , setCourseData] = useState(  {
          "id": "",
          "c_title": "",
          "c_trainer": "",
          "c_duration": "",
          "c_img": "",
          "c_level": "",
          "c_price": 0,
          "c_rating": 0,
          "c_students": 0,
          "c_language": "",
          "c_certificate": false,
          "c_link": "",
          "c_description": "",
          "c_status": ""
        },)
        let { c_title , c_trainer , c_description , c_link , c_img , c_duration} = courseData


        let handleChange = (e)=>{
           let {name , value} =  e.target
           setCourseData({...courseData , [name]:value})
        }

    useEffect(()=>{
      let active = true
      api.get(`/courses/${id}`)
        .then((response) => {
          if (active) setCourseData(response.data)
        })
        .catch((error) => {
          toast.error(error.response?.data?.message || 'Unable to load this course.')
        })
      return () => {
        active = false
      }
    } , [id])

    let handleSubmit = async(e)=>{
        e.preventDefault()
      let res =  await api.put(`/courses/${id}` , courseData)
      handleUpdateCourse(res.data)
      console.log(res);
      if(res.status == 200 && res.data){
             navigate('/')
             toast.success('Course Updated Successfully')
      }


    }


  return (

<div className="min-h-screen bg-gray-100 flex items-center justify-center px-4 py-10">
  <div className="w-full max-w-2xl rounded-2xl bg-white p-8 shadow-xl sm:p-10">

    <h2 className="mb-2 text-3xl font-bold text-gray-800">
      Update a Course
    </h2>
    <p className="mb-8 text-sm text-gray-500">
      Fill in the details below to add a new course.
    </p>

    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <label className="mb-2 block text-sm font-semibold text-gray-700">
          Course Title
        </label>
        <input
          type="text"
          name="c_title"
          value={c_title}
          onChange={handleChange}
          placeholder="Enter course title"
          className="w-full rounded-lg border border-gray-300 bg-gray-50 px-4 py-3 text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-100"
        />
      </div>

      <div>
        <label className="mb-2 block text-sm font-semibold text-gray-700">
          Trainer Name
        </label>
        <input
          type="text"
          name="c_trainer"
          value={c_trainer}
          onChange={handleChange}
          placeholder="Enter trainer name"
          className="w-full rounded-lg border border-gray-300 bg-gray-50 px-4 py-3 text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-100"
        />
      </div>

      <div>
        <label className="mb-2 block text-sm font-semibold text-gray-700">
          Course Description
        </label>
        <textarea
          name="c_description"
          value={c_description}
          onChange={handleChange}
          rows={4}
          placeholder="Describe what students will learn..."
          className="w-full resize-y rounded-lg border border-gray-300 bg-gray-50 px-4 py-3 text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-100"
        />
      </div>

      <div>
        <label className="mb-2 block text-sm font-semibold text-gray-700">
          Course Duration
        </label>
        <input
          type="text"
          name="c_duration"
          value={c_duration}
          onChange={handleChange}
          placeholder="e.g. 6 weeks"
          className="w-full rounded-lg border border-gray-300 bg-gray-50 px-4 py-3 text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-100"
        />
      </div>

      <div>
        <label className="mb-2 block text-sm font-semibold text-gray-700">
          Course Link
        </label>
        <input
          type="url"
          name="c_link"
          value={c_link}
          onChange={handleChange}
          placeholder="https://example.com/course"
          className="w-full rounded-lg border border-gray-300 bg-gray-50 px-4 py-3 text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-100"
        />
      </div>

      <div>
        <label className="mb-2 block text-sm font-semibold text-gray-700">
          Course Image URL
        </label>
        <input
          type="url"
          name="c_img"
          value={c_img}
          onChange={handleChange}
          placeholder="Paste image URL"
          className="w-full rounded-lg border border-gray-300 bg-gray-50 px-4 py-3 text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-100"
        />
      </div>

      <button
        type="submit"
        className="w-full rounded-lg bg-indigo-600 px-6 py-3.5 font-semibold text-white shadow-md transition duration-200 hover:bg-indigo-700 hover:shadow-lg active:scale-[0.98] focus:outline-none focus:ring-4 focus:ring-indigo-200"
      >
        Update Course
      </button>
    </form>
  </div>
</div>

  )
}

export default UpdateCourse