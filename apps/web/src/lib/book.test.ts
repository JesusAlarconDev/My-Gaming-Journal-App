import {
  BOOK_COMPACT_MAX_WIDTH,
  BOOK_SPREAD_MIN_WIDTH,
  announcementLabel,
  canStepCapture,
  isCompactWidth,
  stepCapture,
  START_POSITION,
  canGoNext,
  canGoPrevious,
  captureSlots,
  clampPosition,
  lastPosition,
  layoutForWidth,
  nextPosition,
  positionAfterRemoval,
  positionLabel,
  previousPosition,
  starOffsets,
  type BookPosition,
} from './book';

const at = (entryIndex: number, side: BookPosition['side'] = 'first'): BookPosition => ({
  entryIndex,
  side,
});

describe('layoutForWidth', () => {
  it('shows a spread from the minimum width and a single page below it', () => {
    expect(layoutForWidth(BOOK_SPREAD_MIN_WIDTH)).toBe('spread');
    expect(layoutForWidth(BOOK_SPREAD_MIN_WIDTH - 1)).toBe('single');
    expect(layoutForWidth(360)).toBe('single');
    expect(layoutForWidth(1280)).toBe('spread');
  });
});

describe('spread navigation (one step = one entry)', () => {
  it('moves entry by entry and stops at the ends', () => {
    expect(nextPosition(at(0), 'spread', 3)).toEqual(at(1));
    expect(nextPosition(at(1), 'spread', 3)).toEqual(at(2));
    expect(nextPosition(at(2), 'spread', 3)).toEqual(at(2));
    expect(previousPosition(at(2), 'spread', 3)).toEqual(at(1));
    expect(previousPosition(at(0), 'spread', 3)).toEqual(at(0));
  });

  it('reports the ends through canGoNext and canGoPrevious', () => {
    expect(canGoPrevious(at(0), 'spread', 3)).toBe(false);
    expect(canGoNext(at(0), 'spread', 3)).toBe(true);
    expect(canGoPrevious(at(2), 'spread', 3)).toBe(true);
    expect(canGoNext(at(2), 'spread', 3)).toBe(false);
  });
});

describe('single navigation (one step = one page)', () => {
  it('goes first page, second page, then the next entry', () => {
    expect(nextPosition(at(0), 'single', 2)).toEqual(at(0, 'second'));
    expect(nextPosition(at(0, 'second'), 'single', 2)).toEqual(at(1));
    expect(nextPosition(at(1), 'single', 2)).toEqual(at(1, 'second'));
  });

  it('stops after the last page of the last entry', () => {
    const last = at(1, 'second');
    expect(canGoNext(last, 'single', 2)).toBe(false);
    expect(nextPosition(last, 'single', 2)).toBe(last);
  });

  it('goes back through the pages, landing on the second page of the previous entry', () => {
    expect(previousPosition(at(1), 'single', 2)).toEqual(at(0, 'second'));
    expect(previousPosition(at(0, 'second'), 'single', 2)).toEqual(at(0));
  });

  it('stops before the first page of the first entry', () => {
    const first = at(0);
    expect(canGoPrevious(first, 'single', 2)).toBe(false);
    expect(previousPosition(first, 'single', 2)).toBe(first);
  });

  it('walks the whole book forwards and back again, visiting every page once', () => {
    const forward: BookPosition[] = [at(0)];
    while (canGoNext(forward.at(-1)!, 'single', 3)) {
      forward.push(nextPosition(forward.at(-1)!, 'single', 3));
    }
    expect(forward).toHaveLength(6);

    const backward: BookPosition[] = [forward.at(-1)!];
    while (canGoPrevious(backward.at(-1)!, 'single', 3)) {
      backward.push(previousPosition(backward.at(-1)!, 'single', 3));
    }
    expect(backward.reverse()).toEqual(forward);
  });
});

describe('edge cases with 0 and 1 entries', () => {
  it('cannot move with no entries', () => {
    for (const layout of ['spread', 'single'] as const) {
      expect(canGoNext(START_POSITION, layout, 0)).toBe(false);
      expect(canGoPrevious(START_POSITION, layout, 0)).toBe(false);
      expect(nextPosition(START_POSITION, layout, 0)).toBe(START_POSITION);
    }
  });

  it('cannot move between entries with one entry in a spread', () => {
    expect(canGoNext(at(0), 'spread', 1)).toBe(false);
    expect(canGoPrevious(at(0), 'spread', 1)).toBe(false);
  });

  it('can still turn between the two pages of the only entry in single', () => {
    expect(canGoNext(at(0), 'single', 1)).toBe(true);
    expect(nextPosition(at(0), 'single', 1)).toEqual(at(0, 'second'));
    expect(canGoNext(at(0, 'second'), 'single', 1)).toBe(false);
    expect(canGoPrevious(at(0, 'second'), 'single', 1)).toBe(true);
  });
});

describe('clampPosition', () => {
  it('keeps a valid position', () => {
    expect(clampPosition(at(2, 'second'), 5)).toEqual(at(2, 'second'));
  });

  it('pulls the position back inside the book when entries disappear', () => {
    expect(clampPosition(at(5), 3)).toEqual(at(2));
    expect(clampPosition(at(-1), 3)).toEqual(at(0));
  });

  it('returns the start position for an empty book', () => {
    expect(clampPosition(at(4, 'second'), 0)).toEqual(START_POSITION);
  });
});

describe('changing layout keeps the current entry', () => {
  it('uses the same entry whichever layout renders it', () => {
    const position = at(3, 'second');
    expect(clampPosition(position, 6).entryIndex).toBe(3);
    expect(nextPosition(at(3), 'spread', 6).entryIndex).toBe(4);
    expect(nextPosition(at(3), 'single', 6).entryIndex).toBe(3);
  });
});

describe('positionLabel', () => {
  it('labels the entry in a spread', () => {
    expect(positionLabel(at(1), 'spread', 6)).toBe('Entrada 2 de 6');
    expect(positionLabel(at(1, 'second'), 'spread', 6)).toBe('Entrada 2 de 6');
  });

  it('adds the page in single', () => {
    expect(positionLabel(at(0), 'single', 6)).toBe('Entrada 1 de 6 · Página 1 de 2');
    expect(positionLabel(at(5, 'second'), 'single', 6)).toBe('Entrada 6 de 6 · Página 2 de 2');
  });

  it('is empty when there are no entries', () => {
    expect(positionLabel(START_POSITION, 'spread', 0)).toBe('');
  });
});

describe('announcementLabel', () => {
  it('announces the entry and its game in a spread', () => {
    expect(announcementLabel(at(1), 'spread', 6, 'Hades')).toBe('Entrada 2 de 6: Hades');
  });

  it('adds the page in single', () => {
    expect(announcementLabel(at(1), 'single', 6, 'Hades')).toBe(
      'Entrada 2 de 6, página 1 de 2: Hades',
    );
    expect(announcementLabel(at(1, 'second'), 'single', 6, 'Hades')).toBe(
      'Entrada 2 de 6, página 2 de 2: Hades',
    );
  });
});

describe('lastPosition', () => {
  it('points to the first page of the last entry', () => {
    expect(lastPosition(1)).toEqual(at(0));
    expect(lastPosition(6)).toEqual(at(5));
  });

  it('is the start position when there are no entries', () => {
    expect(lastPosition(0)).toEqual(START_POSITION);
  });

  it('is the end of the book: nothing further in a spread', () => {
    expect(canGoNext(lastPosition(4), 'spread', 4)).toBe(false);
  });
});

describe('the page of a new entry', () => {
  // It is one more "entry" after the real ones: the navigation counts it only while it is on screen.
  const real = 3;
  const virtual = real + 1;
  const newPage = at(real);

  it('is reached from nowhere by turning pages: the last real entry has no next', () => {
    expect(canGoNext(at(real - 1), 'spread', real)).toBe(false);
    expect(canGoNext(at(real - 1, 'second'), 'single', real)).toBe(false);
  });

  it('goes back to the last real entry in a spread', () => {
    expect(canGoPrevious(newPage, 'spread', virtual)).toBe(true);
    expect(previousPosition(newPage, 'spread', virtual)).toEqual(at(real - 1));
  });

  it('cannot go forward in a spread', () => {
    expect(canGoNext(newPage, 'spread', virtual)).toBe(false);
    expect(nextPosition(newPage, 'spread', virtual)).toBe(newPage);
  });

  it('turns between its two pages in single, then goes back to the last real entry', () => {
    expect(nextPosition(newPage, 'single', virtual)).toEqual(at(real, 'second'));
    expect(canGoNext(at(real, 'second'), 'single', virtual)).toBe(false);
    expect(previousPosition(at(real, 'second'), 'single', virtual)).toEqual(newPage);
    expect(previousPosition(newPage, 'single', virtual)).toEqual(at(real - 1, 'second'));
  });

  it('is the only page of an empty book that is being written', () => {
    expect(canGoPrevious(at(0), 'spread', 1)).toBe(false);
    expect(canGoNext(at(0), 'spread', 1)).toBe(false);
    expect(canGoPrevious(at(0), 'single', 1)).toBe(false);
    expect(canGoNext(at(0), 'single', 1)).toBe(true);
  });

  it('is labelled "Nueva entrada" instead of an entry number', () => {
    expect(positionLabel(newPage, 'spread', virtual, true)).toBe('Nueva entrada');
    expect(positionLabel(newPage, 'single', virtual, true)).toBe('Nueva entrada · Página 1 de 2');
    expect(positionLabel(at(real, 'second'), 'single', virtual, true)).toBe(
      'Nueva entrada · Página 2 de 2',
    );
  });

  it('is announced as a new entry, without a game', () => {
    expect(announcementLabel(newPage, 'spread', virtual, '', true)).toBe('Nueva entrada');
    expect(announcementLabel(at(real, 'second'), 'single', virtual, '', true)).toBe(
      'Nueva entrada · Página 2 de 2',
    );
  });

  it('does not change the labels of real entries', () => {
    expect(positionLabel(at(1), 'spread', 6, false)).toBe('Entrada 2 de 6');
    expect(announcementLabel(at(1), 'spread', 6, 'Hades', false)).toBe('Entrada 2 de 6: Hades');
  });
});

describe('captureSlots', () => {
  it('always returns three slots', () => {
    expect(captureSlots([])).toEqual([undefined, undefined, undefined]);
    expect(captureSlots(['a'])).toEqual(['a', undefined, undefined]);
    expect(captureSlots(['a', 'b', 'c'])).toEqual(['a', 'b', 'c']);
  });

  it('ignores images beyond the third', () => {
    expect(captureSlots(['a', 'b', 'c', 'd', 'e'])).toEqual(['a', 'b', 'c']);
  });
});

describe('isCompactWidth', () => {
  it('is compact at 550 px and below, not above', () => {
    expect(isCompactWidth(BOOK_COMPACT_MAX_WIDTH)).toBe(true);
    expect(isCompactWidth(550)).toBe(true);
    expect(isCompactWidth(551)).toBe(false);
    expect(isCompactWidth(360)).toBe(true);
    expect(isCompactWidth(0)).toBe(true);
  });

  it('is always narrower than the spread layout threshold', () => {
    expect(BOOK_COMPACT_MAX_WIDTH).toBeLessThan(BOOK_SPREAD_MIN_WIDTH);
  });
});

describe('stepCapture', () => {
  it('moves one capture at a time in both directions', () => {
    expect(stepCapture(0, 'next', 3)).toBe(1);
    expect(stepCapture(1, 'next', 3)).toBe(2);
    expect(stepCapture(2, 'previous', 3)).toBe(1);
    expect(stepCapture(1, 'previous', 3)).toBe(0);
  });

  it('stops at the ends instead of wrapping around', () => {
    expect(stepCapture(2, 'next', 3)).toBe(2);
    expect(stepCapture(0, 'previous', 3)).toBe(0);
  });

  it('reports the ends through canStepCapture', () => {
    expect(canStepCapture(0, 'previous', 3)).toBe(false);
    expect(canStepCapture(0, 'next', 3)).toBe(true);
    expect(canStepCapture(1, 'previous', 3)).toBe(true);
    expect(canStepCapture(1, 'next', 3)).toBe(true);
    expect(canStepCapture(2, 'previous', 3)).toBe(true);
    expect(canStepCapture(2, 'next', 3)).toBe(false);
  });

  it('pulls an out-of-range index back inside the three captures', () => {
    expect(stepCapture(7, 'next', 3)).toBe(2);
    expect(stepCapture(7, 'previous', 3)).toBe(1);
    expect(stepCapture(-3, 'previous', 3)).toBe(0);
    expect(stepCapture(-3, 'next', 3)).toBe(1);
  });

  it('visits the three captures once each, going forward and back', () => {
    let index = 0;
    const forward = [index];
    while (canStepCapture(index, 'next', 3)) forward.push((index = stepCapture(index, 'next', 3)));
    expect(forward).toEqual([0, 1, 2]);
    const back = [index];
    while (canStepCapture(index, 'previous', 3))
      back.push((index = stepCapture(index, 'previous', 3)));
    expect(back).toEqual([2, 1, 0]);
  });
});

describe('positionAfterRemoval', () => {
  it('goes to the previous entry', () => {
    expect(positionAfterRemoval(3, 5)).toEqual(at(2));
    expect(positionAfterRemoval(1, 4)).toEqual(at(0));
  });

  it('goes to the first entry when the first one was removed', () => {
    expect(positionAfterRemoval(0, 4)).toEqual(at(0));
  });

  it('goes to the new last entry when the last one was removed', () => {
    expect(positionAfterRemoval(4, 4)).toEqual(at(3));
  });

  it('lands on the first page of an entry', () => {
    expect(positionAfterRemoval(2, 5).side).toBe('first');
  });

  it('goes to the start when no entry is left', () => {
    expect(positionAfterRemoval(0, 0)).toEqual(START_POSITION);
  });

  it('stays inside the book when the index is out of range', () => {
    expect(positionAfterRemoval(9, 3)).toEqual(at(2));
    expect(positionAfterRemoval(-4, 3)).toEqual(at(0));
  });
});

describe('starOffsets', () => {
  it('has one offset per star', () => {
    expect(starOffsets).toHaveLength(5);
  });

  it('alternates up and down: 1st high, 2nd low, 3rd high...', () => {
    starOffsets.forEach((offset, index) => {
      if (index % 2 === 0) expect(offset.y).toBeLessThan(0);
      else expect(offset.y).toBeGreaterThan(0);
    });
  });

  it('varies the position and tilt so the stars do not look mechanical', () => {
    expect(new Set(starOffsets.map((o) => o.y)).size).toBeGreaterThan(3);
    expect(new Set(starOffsets.map((o) => o.rotate)).size).toBe(5);
  });
});
