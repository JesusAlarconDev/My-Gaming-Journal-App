import type { Game } from '@game-journal/contracts';
import type { Translate } from '@/lib/i18n';
import { isSampleGame } from '@/lib/removal';

/** What is said about removing a game; the Collection and the game's page say exactly the same. */
export function gameRemovalTexts(t: Translate, game: Game, hasEntry: boolean) {
  const { title } = game;
  return {
    confirmTitle: t('collection.remove.confirmTitle', { title }),
    description: [
      t(hasEntry ? 'collection.remove.confirmWithEntry' : 'collection.remove.confirmNoEntry'),
      isSampleGame(game) ? t('collection.remove.sampleHint') : '',
    ]
      .filter(Boolean)
      .join(' '),
    removedMessage: t(
      hasEntry ? 'collection.remove.removedWithEntry' : 'collection.remove.removed',
      { title },
    ),
    restoredMessage: t(
      hasEntry ? 'collection.remove.restoredWithEntry' : 'collection.remove.restored',
      { title },
    ),
    failMessage: t('collection.remove.error'),
  };
}
