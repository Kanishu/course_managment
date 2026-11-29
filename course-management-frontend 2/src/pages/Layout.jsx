import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { Outlet } from "react-router-dom";

const Layout = () => {
  return (
    <div className="flex min-h-[100vh] flex-col">
      <Navbar />
      <div className="grow">
            <Outlet />
      </div>
      <Footer />
    </div>
  );
};

export default Layout;
