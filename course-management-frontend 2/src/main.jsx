import ReactDOM from "react-dom/client";
import App from "./App";
import { Toaster } from "react-hot-toast";
import UserContext from "./context/UserContext";
import CourseContext from "./context/CourseContext";

let root = ReactDOM.createRoot(document.getElementById("root"));

root.render(
  <UserContext>
   <CourseContext>
    <App/>
    <Toaster/>
   </CourseContext>
  </UserContext>,
);
