import type { ComponentType, ReactNode } from 'react';

export type UIProps = {
  children?: ReactNode;
  className?: string;
  [key: string]: any;
};

export declare const Badge: ComponentType<UIProps>;
export declare const Button: ComponentType<UIProps>;
export declare const PageHeader: ComponentType<UIProps>;
export declare const Panel: ComponentType<UIProps>;
export declare const ServiceCard: ComponentType<UIProps>;
export declare const SidebarItem: ComponentType<UIProps>;
export declare const SidebarSubItem: ComponentType<UIProps>;
export declare const StatCard: ComponentType<UIProps>;
export declare const StepCard: ComponentType<UIProps>;
export declare const Tile: ComponentType<UIProps>;

export * from '@/lib/design/categories';
