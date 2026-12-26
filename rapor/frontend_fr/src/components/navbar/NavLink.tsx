'use client';

import React, { ReactNode } from 'react';
import Link, { LinkProps } from 'next/link';
import { usePathname } from 'next/navigation';

interface NavLinkProps extends LinkProps {
  children: ReactNode;
  className?: string;
}

const NavLink: React.FC<NavLinkProps> = ({ href, children, className = '', ...rest }) => {
  const pathname = usePathname();
  const isActive = pathname === href;

  return (
    <Link
      href={href}
      {...rest}
      className={`tab ${isActive ? 'is-active' : ''} ${className}`.trim()}
    >
      {children}
    </Link>
  );
};

export default NavLink;
