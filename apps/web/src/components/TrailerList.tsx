import { Play, SquareArrowOutUpRight } from 'lucide-react';
import type { GameVideo } from '@game-journal/contracts';
import { useT } from '@/lib/i18n';

/**
 * Trailers as links to YouTube, each with the picture of its video: nothing is embedded. The
 * picture is asked for without saying which page it is on.
 */
export function TrailerList({ videos, lang }: { videos: readonly GameVideo[]; lang?: string }) {
  const t = useT();
  return (
    <ul className="grid gap-4 min-[30rem]:grid-cols-2 lg:grid-cols-3">
      {videos.map(({ name, youtubeId }) => (
        <li key={youtubeId}>
          <a
            href={`https://www.youtube.com/watch?v=${encodeURIComponent(youtubeId)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="group block rounded-sm bg-paper p-2 shadow-paper ring-1 ring-cocoa/5"
          >
            <span className="relative block bg-cream">
              <img
                src={`https://i.ytimg.com/vi/${encodeURIComponent(youtubeId)}/mqdefault.jpg`}
                alt=""
                loading="lazy"
                referrerPolicy="no-referrer"
                className="aspect-video w-full object-cover"
              />
              <span
                aria-hidden="true"
                className="absolute inset-0 m-auto flex h-12 w-12 items-center justify-center rounded-full bg-cocoa/80 text-paper motion-safe:transition-transform motion-safe:group-hover:scale-110"
              >
                <Play size={22} className="fill-current" />
              </span>
            </span>
            <span className="mt-2 flex min-h-11 items-center gap-1 text-sm font-semibold underline-offset-4 group-hover:underline">
              <span lang={lang} className="min-w-0 break-words">
                {name}
              </span>
              <SquareArrowOutUpRight aria-hidden="true" size={14} className="shrink-0" />
              <span className="sr-only">{t('common.opensInNewTab')}</span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
