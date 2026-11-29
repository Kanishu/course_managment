import { useContext } from "react";
import { Link } from "react-router-dom";
import { UserContextContainer } from "../context/userContextValue";

const Navbar = () => {
  let {user , logout} = useContext(UserContextContainer)
  return (
    <div className="flex bg-amber-200 items-center h-[60px] text-2xl justify-around">
      <div className="logo">
        <span>Course</span>
        <span>DCL</span>
      </div>
      <nav className="flex gap-20">
      {user?.role=='admin' && <Link to='/addcourse'>Add Course</Link>}
        <Link to="/">Courses</Link>
        {user && <Link to="/cart">My Courses</Link>}
        {user?<button onClick={logout} className="bg-red-500 px-5 rounded-2xl">Logout</button>:<Link to="/login">Login</Link>}
       {user &&  <div className="h-[40px] w-[40px] rounded-full bg-amber-500 flex items-center justify-center">{user?.username.charAt(0)}</div>}
      </nav>
    </div>
  );
};

export default Navbar;