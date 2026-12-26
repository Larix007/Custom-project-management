// The ink that reads on a colour chosen as data (a stage, a user, a rule): white
// or the dark ink, by the rule of the drawings (R-PLN-45). Pure.
import { hexToRgb, textColorOn } from '../../domain/util/colors';

const DARK_INK = '#14161c';

/** The text colour on `background`; nothing when the colour does not read (a variable of the theme goes with the ink of the theme). */
export const inkOn = (background: string): string | undefined => (hexToRgb(background) ? textColorOn(background, DARK_INK) : undefined);
