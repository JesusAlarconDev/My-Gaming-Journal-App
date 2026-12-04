import { useState } from 'react';
import { useT } from '@/lib/i18n';
import { ImageViewer } from './ImageViewer';

/** IGDB's picture in its largest size; any other address is left as it is. */
const enlarged = (url: string) => url.replace('/t_screenshot_big/', '/t_1080p/');

/** The screenshots of a game: pressing one shows it bigger, to go through them one by one. */
export function ScreenshotGallery({ title, urls }: { title: string; urls: readonly string[] }) {
  const t = useT();
  const [shown, setShown] = useState<number>();

  return (
    <>
      <ul className="grid gap-4 min-[30rem]:grid-cols-2 lg:grid-cols-3">
        {urls.map((url, index) => (
          <li key={url} className="rounded-sm bg-paper p-2 shadow-paper ring-1 ring-cocoa/5">
            <button
              type="button"
              onClick={() => setShown(index)}
              aria-label={t('gameDetail.screenshotOpen', { n: index + 1, title })}
              className="block w-full cursor-zoom-in"
            >
              <img
                src={url}
                alt={t('gameDetail.screenshotAlt', { n: index + 1, title })}
                loading="lazy"
                className="aspect-video w-full object-cover"
              />
            </button>
          </li>
        ))}
      </ul>
      {shown !== undefined && urls[shown] && (
        <ImageViewer
          label={t('gameDetail.screenshotViewer', { title })}
          urls={urls.map(enlarged)}
          index={shown}
          altFor={(n) => t('gameDetail.screenshotAlt', { n, title })}
          onChange={setShown}
          onClose={() => setShown(undefined)}
        />
      )}
    </>
  );
}
