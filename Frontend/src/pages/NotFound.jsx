import React from "react";
import { Link } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";

const NotFound = () => (
  <div className="min-h-screen">
    <Header />
    <main className="mx-auto max-w-xl px-4 pt-40 pb-28 text-center">
      <p className="text-6xl font-semibold text-[#790d16]">404</p>
      <h1 className="mt-2 text-2xl font-semibold text-[#33221c]">Page Not Found</h1>
      <p className="mt-2 text-sm text-[#33221c]/65">
        The page you are looking for doesn&apos;t exist or has moved.
      </p>
      <div className="mt-6 flex justify-center gap-3">
        <Link to="/" className="rounded-full bg-[#790d16] px-6 py-2.5 text-sm font-medium text-white">
          Go Home
        </Link>
        <Link to="/menu" className="rounded-full border border-[#790d16]/25 bg-white px-6 py-2.5 text-sm font-medium text-[#790d16]">
          Browse Menu
        </Link>
      </div>
    </main>
    <Footer />
  </div>
);

export default NotFound;
