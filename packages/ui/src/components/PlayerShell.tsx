import { ComponentProps, FC } from 'react';

import { cn } from '../utils';
import { WallpaperLayer } from './Wallpaper';

type PlayerShellProps = ComponentProps<'div'>;

export const PlayerShell: FC<PlayerShellProps> = ({
  children,
  className,
  ...props
}) => {
  return (
    <div
      className={cn(
        'grid h-screen w-screen grid-rows-[auto_1fr_auto] overflow-hidden',
        'pt-[env(safe-area-inset-top,0px)] pr-[env(safe-area-inset-right,0px)] pb-[env(safe-area-inset-bottom,0px)] pl-[env(safe-area-inset-left,0px)]',
        className,
      )}
      {...props}
    >
      <WallpaperLayer />
      {children}
    </div>
  );
};
