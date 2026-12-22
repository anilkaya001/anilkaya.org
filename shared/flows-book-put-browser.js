import { printPosition } from "./flows-book-dates.js";
import { BOOK_DOC, bookNamed, canHold, cleanName, emptyBooks, nameBook, openBooks, packBooks, positionFrom, putPosition } from "./flows-book-doc.js";
import { HOLD_WORDS, sayPosition } from "./flows-book-say.js";

export const bookDoc = Object.freeze({ BOOK_DOC, HOLD_WORDS, bookNamed, canHold, cleanName, emptyBooks, nameBook, openBooks, packBooks, positionFrom, printPosition, putPosition, sayPosition });

if (typeof window !== "undefined") window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { bookDoc }));
