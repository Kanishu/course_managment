import { createBrowserRouter, RouterProvider } from "react-router-dom";
import Layout from "./pages/Layout";
import SignUp from "./pages/SignUp";
import Login from "./pages/Login";
import Course from "./pages/Course";
import Cart from "./pages/Cart";
import "./App.css";
import ProtectedRoute from "./route/ProtectedRoute";
import AddCourse from "./pages/AddCourse";
import PrivateRoute from "./route/PrivateRoute";
import UpdateCourse from "./pages/UpdateCourse";
import CourseDetails from "./pages/CourseDetails";

const App = () => {
  let myRouter = createBrowserRouter([
    {
      path: "/",
      element: <Layout />,
      children: [
        {
          path: "signup",
          element: <SignUp />,
        },
        {
          path: "login",
          element: <Login />,
        },
        {
          path:'/',
          element: <ProtectedRoute>
            <Course />
          </ProtectedRoute>,
        },
        {
          path: "cart",
          element: <ProtectedRoute>
            <Cart />
          </ProtectedRoute>,
        },{
          path:'addcourse',
          element:<PrivateRoute>
            <AddCourse/>
          </PrivateRoute>
        },{
          path:'course/:id',
          element:<PrivateRoute>
            <UpdateCourse/>
          </PrivateRoute>
        },{
          path:'/coursedetails/:id',
          element:<ProtectedRoute>
            <CourseDetails/>
          </ProtectedRoute>
        }
      ],
    },
  ]);

  return <RouterProvider router={myRouter} />;
};

export default App;