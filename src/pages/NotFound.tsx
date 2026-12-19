import { useLocation } from "react-router-dom";
import { useEffect } from "react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error(
      "404 Error: User attempted to access non-existent route:",
      location.pathname
    );
  }, [location.pathname]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#141210]">
      <div className="text-center">
        <h1 className="text-4xl font-serif text-[#F6F1EA] mb-4">404</h1>
        <p className="text-xl text-[#B8AFA6] mb-4">This page is not here.</p>
        <a href="/today" className="text-[#D97742] hover:text-[#E48957] underline">
          Return to Today
        </a>
      </div>
    </div>
  );
};

export default NotFound;
