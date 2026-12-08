import React from 'react';

const StaffActivityHeader = ({ title, rightAction }) => {
  return (
    <header className="sticky top-0 z-40 shrink-0 border-b border-[#e6d6c1] bg-[#f8f2e8]">
      <div className="mx-auto flex min-h-16 w-full max-w-[100rem] items-center justify-between gap-2 px-3 sm:px-5">
        <div className="flex min-w-0 items-center">
          <h1 className="font-bold leading-tight text-[#38271b] sm:text-xl">{title}</h1>
        </div>
        {rightAction}
      </div>
    </header>
  );
};

export default StaffActivityHeader;
