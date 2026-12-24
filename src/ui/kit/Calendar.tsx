// The calendar of the date entries (form and grid): a month whose weeks start
// on the day the user chose in his preferences, where the calendar of the
// browser follows the language of the device only. The focus stays where it
// was (the cell being edited): the days answer the mouse, the entry the keys.
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { monthGrid, openingMonth, shiftMonth, weekdayOrder } from './calendar-rules';
import { useFormats, useT } from './context';
import { Icon } from './icons';
import { Popover, type Anchor } from './Popover';

export interface DatePopoverProps {
  anchor: Anchor;
  /** The date held, yyyy-mm-dd, or anything else for none. */
  value: string;
  onPick(iso: string): void;
  onClose(): void;
}

const todayIso = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

export function DatePopover({ anchor, value, onPick, onClose }: DatePopoverProps): JSX.Element | null {
  const t = useT();
  const { firstWeekday = 1 } = useFormats();
  const today = todayIso();
  const [shown, setShown] = useState(() => openingMonth(value, today));
  const weeks = useMemo(() => monthGrid(shown.year, shown.month, firstWeekday), [shown.year, shown.month, firstWeekday]);
  const language = typeof document !== 'undefined' && document.documentElement.lang ? document.documentElement.lang : undefined;
  const names = useMemo(() => {
    const short = new Intl.DateTimeFormat(language, { weekday: 'short', timeZone: 'UTC' });
    // 2024-01-01 was a Monday.
    return weekdayOrder(firstWeekday).map((weekday) => ({ weekday, name: short.format(new Date(Date.UTC(2024, 0, weekday))) }));
  }, [firstWeekday, language]);
  const title = new Intl.DateTimeFormat(language, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(shown.year, shown.month - 1, 1)));
  const move = (delta: number) => (): void => setShown(shiftMonth(shown.year, shown.month, delta));
  // The focus stays in the entry: picking a day is not leaving the cell.
  const keep = (event: MouseEvent): void => event.preventDefault();

  return (
    <Popover anchor={anchor} onClose={onClose} align="end" class="calendar" role="dialog" label={t('kit.pickDate')}>
      <div class="calendar__head" onMouseDown={keep}>
        <button type="button" class="btn btn--ghost btn--icon" tabIndex={-1} aria-label={t('kit.previousMonth')} title={t('kit.previousMonth')} onClick={move(-1)} data-testid="calendar-previous">
          <Icon name="chevronLeft" size="sm" />
        </button>
        <span class="calendar__title" data-testid="calendar-title" data-month={`${shown.year}-${String(shown.month).padStart(2, '0')}`}>{title}</span>
        <button type="button" class="btn btn--ghost btn--icon" tabIndex={-1} aria-label={t('kit.nextMonth')} title={t('kit.nextMonth')} onClick={move(1)} data-testid="calendar-next">
          <Icon name="chevronRight" size="sm" />
        </button>
      </div>
      <div class="calendar__grid" role="grid" data-first-weekday={firstWeekday} onMouseDown={keep}>
        {names.map((item) => <span key={item.weekday} class="calendar__weekday" data-weekday={item.weekday}>{item.name}</span>)}
        {weeks.flat().map((day) => (
          <button
            key={day.iso} type="button" tabIndex={-1} data-date={day.iso}
            class={`calendar__day${day.inMonth ? '' : ' calendar__day--out'}${day.iso === today ? ' calendar__day--today' : ''}`}
            aria-pressed={day.iso === value ? 'true' : 'false'}
            onClick={() => {
              onPick(day.iso);
              onClose();
            }}
          >
            {day.day}
          </button>
        ))}
      </div>
      <div class="calendar__foot" onMouseDown={keep}>
        <button type="button" class="btn btn--ghost btn--sm" tabIndex={-1} onClick={() => { onPick(today); onClose(); }} data-testid="calendar-today">{t('kit.today')}</button>
      </div>
    </Popover>
  );
}
