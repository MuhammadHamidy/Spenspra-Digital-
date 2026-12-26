'use client';

import React, {ReactNode} from 'react';
import Link, {LinkProps} from 'next/link';
import {usePathname} from 'next/navigation';
import {Text} from "@/components/Text";

interface NavLinkProps extends LinkProps {
  children: ReactNode;
  className?: string;
}

const NavLink: React.FC<NavLinkProps> = ({href, children, className = '', ...rest}) => {
  const pathname = usePathname();
  const isActive = pathname === href;

  return (
    <Link href={href} {...rest} className={`tab ${isActive ? 'is-active' : ''} ${className}`.trim()}>
      <Text variant="button" level="xs">
        {children}
      </Text>
    </Link>
  );
};

export default NavLink;
