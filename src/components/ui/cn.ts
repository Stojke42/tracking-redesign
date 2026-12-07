import clsx, { type ClassValue } from 'clsx';
import { cx } from '@/utils/cx';

/** clsx + Untitled UI's tailwind-merge config, so a `className` override wins over the component's defaults. */
export const cn = (...v: ClassValue[]) => cx(clsx(v));
