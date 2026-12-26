// A view that has a sheet of its own for the printer (the chart of a Gantt on
// one wide page, a report with its sections): the sheet replaces the page
// while it is printed, however the printing was asked - the button of the
// view, the command "Print this view", the menu of the browser - and goes
// away afterwards. The printing itself is asked of the host port.
import { useEffect, useRef } from 'preact/hooks';

export interface PrintSheet {
  /** Puts the sheet in place, then prints; `print` is the one of the host port. */
  print(print: () => void): void;
}

/** `flag` is the class set on the document while the sheet stands for the page. */
export function usePrintSheet(build: () => HTMLElement | null, flag: string): PrintSheet {
  const latest = useRef(build);
  latest.current = build;
  const sheet = useRef<HTMLElement | null>(null);
  const remove = (): void => {
    sheet.current?.remove();
    sheet.current = null;
    document.documentElement.classList.remove(flag);
  };
  const place = (): void => {
    remove();
    const built = latest.current();
    if (!built) return;
    sheet.current = built;
    document.body.append(built);
    document.documentElement.classList.add(flag);
  };
  useEffect(() => {
    window.addEventListener('beforeprint', place);
    window.addEventListener('afterprint', remove);
    return () => {
      window.removeEventListener('beforeprint', place);
      window.removeEventListener('afterprint', remove);
      remove();
    };
  }, []);
  return {
    print(print) {
      place();
      print();
    },
  };
}
